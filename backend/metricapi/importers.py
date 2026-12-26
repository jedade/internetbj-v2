"""Import des indicateurs au format « long » (une ligne = un indicateur × une période × une dimension).

Format accepté (Excel : onglet « Donnees_long » ou première feuille ; ou CSV séparé par , ou ;) :

    theme | code | indicateur | unite | periode | type_periode | valeur | source | note
    [+ colonnes facultatives : dimension | source_url]

- `code` devient le slug de l'indicateur. Si un même code porte plusieurs libellés « indicateur »
  différents et qu'aucune colonne « dimension » n'est fournie, la partie variable du libellé
  devient la dimension (ex. « IRI – Sécurité » → indicateur « IRI », dimension « Sécurité »).
- `periode` : « 2024 », « 2025-T3 » ou « 2026-07 ».
- L'import est idempotent : une valeur déjà présente (même indicateur, période, dimension) est mise
  à jour si elle a changé, sinon laissée telle quelle.
- Les métadonnées d'un indicateur existant (nom, unité, source…) ne sont complétées que si elles
  sont vides : ce qui a été corrigé dans l'admin n'est jamais écrasé.
"""
import csv
import io
import os
import re
from collections import OrderedDict, defaultdict
from dataclasses import dataclass, field
from datetime import datetime

from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify

from metricapi import constants
from metricapi.models import Category, Metric, MetricValue

COLUMNS = ["theme", "code", "indicateur", "unite", "periode", "type_periode", "valeur", "source", "note"]
OPTIONAL = ["dimension", "source_url"]

_Q = re.compile(r"^(\d{4})-T([1-4])$")
_M = re.compile(r"^(\d{4})-(\d{1,2})$")
_Y = re.compile(r"^(\d{4})$")


def parse_period(raw):
    """Retourne (frequency, datetime aware) ou lève ValueError."""
    s = str(raw).strip()
    if isinstance(raw, (int, float)) and float(raw).is_integer():
        s = str(int(raw))
    if m := _Q.match(s):
        y, q = int(m[1]), int(m[2])
        return constants.FREQUENCIES.QUATER, timezone.make_aware(datetime(y, 3 * (q - 1) + 1, 1))
    if m := _M.match(s):
        y, mo = int(m[1]), int(m[2])
        if not 1 <= mo <= 12:
            raise ValueError(f"mois invalide : {s}")
        return constants.FREQUENCIES.MONTH, timezone.make_aware(datetime(y, mo, 1))
    if m := _Y.match(s):
        return constants.FREQUENCIES.YEAR, timezone.make_aware(datetime(int(m[1]), 1, 1))
    raise ValueError(f"période non reconnue : « {s} » (attendu 2024, 2025-T3 ou 2026-07)")


def period_label(frequency, dt):
    """Libellé lisible d'une période, inverse de parse_period."""
    if frequency == constants.FREQUENCIES.QUATER:
        return f"{dt.year}-T{(dt.month - 1) // 3 + 1}"
    if frequency == constants.FREQUENCIES.MONTH:
        return f"{dt.year}-{dt.month:02d}"
    if frequency == constants.FREQUENCIES.YEAR:
        return str(dt.year)
    return dt.date().isoformat()


def _num(v):
    if v is None or (isinstance(v, str) and not v.strip()):
        raise ValueError("valeur vide")
    if isinstance(v, str):
        v = v.replace(" ", "").replace("\xa0", "").replace(" ", "").replace(",", ".")
    f = float(v)
    return int(f) if f.is_integer() and abs(f) < 1e15 else f


def _common_prefix(labels):
    p = os.path.commonprefix(labels)
    # couper sur une frontière de mot et retirer les séparateurs finaux
    if p and not all(lab == p for lab in labels):
        p = p[: p.rfind(" ") + 1] if " " in p else ""
    return p.rstrip(" –-:·").strip()


def read_rows(fileobj, filename):
    """Lit un fichier Excel ou CSV et retourne une liste de dicts (clés en minuscules)."""
    name = (filename or "").lower()
    if name.endswith((".xlsx", ".xlsm")):
        from openpyxl import load_workbook

        wb = load_workbook(fileobj, read_only=True, data_only=True)
        ws = wb["Donnees_long"] if "Donnees_long" in wb.sheetnames else wb.worksheets[0]
        it = ws.iter_rows(values_only=True)
        header = [str(h).strip().lower() if h is not None else "" for h in next(it)]
        rows = [dict(zip(header, r)) for r in it if any(c is not None and str(c).strip() for c in r)]
        wb.close()
        return rows
    raw = fileobj.read()
    text = raw.decode("utf-8-sig") if isinstance(raw, bytes) else raw
    dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t")
    reader = csv.DictReader(io.StringIO(text), dialect=dialect)
    return [{(k or "").strip().lower(): v for k, v in r.items()} for r in reader]


@dataclass
class ImportReport:
    dry_run: bool = False
    rows: int = 0
    metrics_created: list = field(default_factory=list)
    metrics_completed: list = field(default_factory=list)
    categories_created: list = field(default_factory=list)
    values_created: int = 0
    values_updated: int = 0
    values_unchanged: int = 0
    errors: list = field(default_factory=list)  # (n° de ligne, message)

    @property
    def ok(self):
        return not self.errors

    def summary(self):
        mode = "SIMULATION — rien n'a été enregistré" if self.dry_run else "Import enregistré"
        return (
            f"{mode}. {self.rows} lignes lues · indicateurs créés : {len(self.metrics_created)}, "
            f"complétés : {len(self.metrics_completed)} · thèmes créés : {len(self.categories_created)} · "
            f"valeurs créées : {self.values_created}, mises à jour : {self.values_updated}, "
            f"inchangées : {self.values_unchanged} · lignes rejetées : {len(self.errors)}"
        )


class _DryRun(Exception):
    pass


def import_rows(rows, dry_run=False, user=None, stop_on_error=False):
    report = ImportReport(dry_run=dry_run, rows=len(rows))
    missing = [c for c in ("code", "periode", "valeur") if rows and c not in rows[0]]
    if missing:
        report.errors.append((1, f"colonnes obligatoires absentes : {', '.join(missing)}"))
        return report

    # 1. validation et regroupement par code
    parsed = []
    for i, r in enumerate(rows, start=2):  # ligne 1 = en-tête
        code = str(r.get("code") or "").strip()
        try:
            if not code:
                raise ValueError("code vide")
            freq, dt = parse_period(r.get("periode"))
            val = _num(r.get("valeur"))
        except (ValueError, TypeError) as exc:
            report.errors.append((i, str(exc)))
            continue
        parsed.append((i, code, freq, dt, val, r))

    if report.errors and stop_on_error:
        return report

    by_code = OrderedDict()
    for p in parsed:
        by_code.setdefault(p[1], []).append(p)

    try:
        with transaction.atomic():
            for code, items in by_code.items():
                first = items[0][5]
                labels = sorted({str(it[5].get("indicateur") or "").strip() for it in items} - {""})
                explicit_dim = any(str(it[5].get("dimension") or "").strip() for it in items)
                derive_dim = len(labels) > 1 and not explicit_dim
                prefix = _common_prefix(labels) if derive_dim else ""
                name = (prefix or code) if derive_dim else (labels[0] if labels else code)

                # thème
                cat = None
                theme = str(first.get("theme") or "").strip()
                if theme:
                    cat = Category.objects.filter(name=theme).first()
                    if not cat:
                        slug = slugify(theme)[:110] or None
                        if slug and Category.objects.filter(slug=slug).exists():
                            slug = f"{slug}-{Category.objects.count()}"
                        cat = Category.objects.create(name=theme, slug=slug, created_by=user)
                        report.categories_created.append(theme)

                # indicateur
                metric = Metric.objects.filter(slug=code).first()
                notes = {str(it[5].get("note") or "").strip() for it in items}
                metric_note = notes.pop() if len(notes) == 1 else ""
                freqs = defaultdict(int)
                for it in items:
                    freqs[it[2]] += 1
                meta = {
                    "name": name[:255],
                    "unit": str(first.get("unite") or "").strip()[:80],
                    "source": str(first.get("source") or "").strip()[:500],
                    "source_url": str(first.get("source_url") or "").strip()[:500],
                    "comment": metric_note,
                    "dimension_label": "Détail" if derive_dim else ("Dimension" if explicit_dim else ""),
                }
                if metric is None:
                    metric = Metric.objects.create(
                        slug=code,
                        category=cat,
                        metric_type=constants.METRIC_TYPES.NUMBER,
                        min_frequency=max(freqs, key=freqs.get),
                        created_by=user,
                        **meta,
                    )
                    report.metrics_created.append(code)
                else:
                    changed = []
                    for k, v in meta.items():
                        if v and not getattr(metric, k):
                            setattr(metric, k, v)
                            changed.append(k)
                    if cat and not metric.category_id:
                        metric.category = cat
                        changed.append("category")
                    if changed:
                        metric.save()
                        report.metrics_completed.append(code)

                # valeurs
                existing = {
                    (mv.frequency, mv.frequency_value, mv.dimension): mv
                    for mv in MetricValue.objects.filter(metric=metric)
                }
                for (line, _c, freq, dt, val, r) in items:
                    if explicit_dim:
                        dim = str(r.get("dimension") or "").strip()
                    elif derive_dim:
                        label = str(r.get("indicateur") or "").strip()
                        # on ne retire les séparateurs qu'en tête : « 2001:4320:: » garde ses « :: »
                        dim = label[len(prefix):].lstrip(" –-:·").rstrip() if prefix and label.startswith(prefix) else label
                    else:
                        dim = ""
                    dim = dim[:120]
                    note = "" if metric_note else str(r.get("note") or "").strip()
                    mv = existing.get((freq, dt, dim))
                    if mv is None:
                        mv = MetricValue.objects.create(
                            metric=metric, frequency=freq, frequency_value=dt, dimension=dim,
                            data={"value": val}, note=note, created_by=user,
                        )
                        existing[(freq, dt, dim)] = mv
                        report.values_created += 1
                    elif mv.data.get("value") != val or (note and mv.note != note):
                        mv.data = {**mv.data, "value": val}
                        if note:
                            mv.note = note
                        mv.save()
                        report.values_updated += 1
                    else:
                        report.values_unchanged += 1
            if dry_run:
                raise _DryRun()
    except _DryRun:
        pass
    return report


def log_import(report, filename, user=None):
    from metricapi.models import ImportLog

    return ImportLog.objects.create(
        user=user if getattr(user, "is_authenticated", False) else None,
        filename=str(filename)[:255],
        dry_run=report.dry_run,
        rows=report.rows,
        metrics_created=len(report.metrics_created),
        values_created=report.values_created,
        values_updated=report.values_updated,
        errors=len(report.errors),
        summary=report.summary(),
        error_details="\n".join(f"ligne {n} : {m}" for n, m in report.errors[:500]),
    )
