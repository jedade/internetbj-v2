"""Import des indicateurs au format « long » (une ligne = un indicateur × une période × une dimension).

Format accepté (Excel : onglet « Donnees_long » ou première feuille ; ou CSV séparé par , ou ;) :

    theme | code | indicateur | unite | periode | type_periode | valeur | source | note
    [+ colonnes facultatives : dimension | source_url | description]

- `code` devient le slug de l'indicateur. Si un même code porte plusieurs libellés « indicateur »
  différents et qu'aucune colonne « dimension » n'est fournie, la partie variable du libellé
  devient la dimension (ex. « IRI – Sécurité » → indicateur « IRI », dimension « Sécurité »).
  Pour un indicateur qui existe déjà, les dimensions connues font foi : un fichier partiel ne crée
  pas de série parallèle, et une ligne ambiguë est rejetée (ajouter la colonne « dimension »).
- `periode` : « 2024 », « 2025-T3 », « 2026-07 » ou une date « 2026-07-15 » (selon `type_periode`).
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
from datetime import date, datetime

from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify

from metricapi import constants
from metricapi.models import Category, Metric, MetricValue

COLUMNS = ["theme", "code", "indicateur", "unite", "periode", "type_periode", "valeur", "source", "note"]
OPTIONAL = ["dimension", "source_url", "description"]

_Q = re.compile(r"^(\d{4})-T([1-4])$")
_M = re.compile(r"^(\d{4})-(\d{1,2})$")
_Y = re.compile(r"^(\d{4})$")


_D = re.compile(r"^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::\d{2})?.*)?$")

F_ = constants.FREQUENCIES
FREQ_BY_LABEL = {
    "annee": F_.YEAR, "year": F_.YEAR, "trimestre": F_.QUATER, "quater": F_.QUATER, "quarter": F_.QUATER,
    "mois": F_.MONTH, "month": F_.MONTH, "semaine": F_.WEEK, "week": F_.WEEK, "jour": F_.DAY, "day": F_.DAY,
    "heure": F_.HOUR, "hour": F_.HOUR, "none": F_.NONE,
}
PERIODIC = (F_.YEAR, F_.QUATER, F_.MONTH)
MIN_YEAR, MAX_YEAR = 1900, 2100


def period_start(frequency, dt):
    """Début de la période (année, trimestre, mois) ; date inchangée pour les autres fréquences."""
    if frequency not in PERIODIC:
        return dt
    month = {F_.YEAR: 1, F_.QUATER: 3 * ((dt.month - 1) // 3) + 1}.get(frequency, dt.month)
    return dt.replace(month=month, day=1, hour=0, minute=0, second=0, microsecond=0)


def period_key(frequency, dt):
    """Deux dates de la même période donnent la même clé (2024-01-01 et 2024-12-31 pour une année)."""
    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt)
    return frequency, period_start(frequency, dt)


def _aware(*args):
    if not MIN_YEAR <= args[0] <= MAX_YEAR:
        raise ValueError(f"année hors limites : {args[0]}")
    return timezone.make_aware(datetime(*args))


def parse_period(raw, kind=None):
    """Retourne (frequency, datetime aware) ou lève ValueError. `kind` : colonne type_periode (facultative)."""
    asked = FREQ_BY_LABEL.get(slugify(str(kind or "")))
    if isinstance(raw, (datetime, date)):
        # Excel transforme « 2026-07 » en date : premier jour du mois sans autre précision = un mois
        d = raw if isinstance(raw, datetime) else datetime(raw.year, raw.month, raw.day)
        freq = asked or (F_.MONTH if d.day == 1 and not (d.hour or d.minute) else F_.DAY)
        return freq, period_start(freq, _aware(d.year, d.month, d.day, d.hour, d.minute))
    s = str(raw).strip()
    if isinstance(raw, (int, float)) and float(raw).is_integer():
        s = str(int(raw))
    if m := _Q.match(s):
        y, q = int(m[1]), int(m[2])
        return F_.QUATER, _aware(y, 3 * (q - 1) + 1, 1)
    if m := _M.match(s):
        y, mo = int(m[1]), int(m[2])
        if not 1 <= mo <= 12:
            raise ValueError(f"mois invalide : {s}")
        return F_.MONTH, _aware(y, mo, 1)
    if m := _Y.match(s):
        return F_.YEAR, _aware(int(m[1]), 1, 1)
    if m := _D.match(s):
        d = datetime.fromisoformat(f"{m[1]}T{m[2] or '00:00'}")
        freq = asked or F_.DAY
        return freq, period_start(freq, _aware(d.year, d.month, d.day, d.hour, d.minute))
    raise ValueError(f"période non reconnue : « {s} » (attendu 2024, 2025-T3, 2026-07 ou 2026-07-15)")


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


def _limited(rows, max_rows):
    """Arrête la lecture dès que le plafond est dépassé (un petit .xlsx peut contenir des millions de lignes)."""
    out = []
    for r in rows:
        out.append(r)
        if max_rows and len(out) > max_rows:
            raise ValueError(f"trop de lignes ({max_rows} au plus)")
    return out


def read_rows(fileobj, filename, max_rows=None):
    """Lit un fichier Excel ou CSV et retourne une liste de dicts (clés en minuscules)."""
    name = (filename or "").lower()
    if name.endswith((".xlsx", ".xlsm")):
        from openpyxl import load_workbook

        wb = load_workbook(fileobj, read_only=True, data_only=True)
        ws = wb["Donnees_long"] if "Donnees_long" in wb.sheetnames else wb.worksheets[0]
        it = ws.iter_rows(values_only=True)
        header = [str(h).strip().lower() if h is not None else "" for h in next(it)]
        rows = _limited(
            (dict(zip(header, r)) for r in it if any(c is not None and str(c).strip() for c in r)), max_rows
        )
        wb.close()
        return rows
    raw = fileobj.read()
    text = raw.decode("utf-8-sig") if isinstance(raw, bytes) else raw
    dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t")
    reader = csv.DictReader(io.StringIO(text), dialect=dialect)
    return _limited(({(k or "").strip().lower(): v for k, v in r.items()} for r in reader), max_rows)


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


SEPARATORS = " –-:·"


def _known_dimensions(values):
    """Dimensions déjà enregistrées pour un indicateur, y compris les libellés des anciennes valeurs « liste »."""
    out = set()
    for mv in values:
        v = mv.data.get("value") if isinstance(mv.data, dict) else None
        if isinstance(v, list):
            out |= {str(i.get("label", "")) for i in v if isinstance(i, dict)}
        else:
            out.add(mv.dimension)
    return out


def _dimensions_of_existing(items, known):
    """Dimension de chaque ligne d'un indicateur EXISTANT, sans colonne « dimension ».

    Retourne ({n° de ligne: dimension}, [(n° de ligne, erreur)]). Les dimensions connues font foi ;
    une ligne qu'on ne sait pas rattacher est rejetée plutôt que de créer une série parallèle.
    """
    out, errors = {}, []
    named = sorted(known - {""}, key=len, reverse=True)
    label_of = {line: str(r.get("indicateur") or "").strip() for line, _c, _f, _d, _v, r in items}
    if not named:
        # série simple : le libellé a pu être reformulé, mais deux lignes d'une même période sont ambiguës
        seen = {}
        for line, _c, freq, dt, _v, _r in items:
            if seen.setdefault((freq, dt), label_of[line]) != label_of[line]:
                errors.append((line, f"« {label_of[line]} » : plusieurs libellés pour la même période, "
                                     "ajouter la colonne « dimension »"))
            else:
                out[line] = ""
        return out, errors

    prefixes = set()
    for line, label in label_of.items():
        for dim in named:
            head = label[: -len(dim)]
            if label == dim or (label.endswith(dim) and head[-1:] in tuple(SEPARATORS)):
                out[line] = dim
                if head:
                    prefixes.add(head)
                break
    for line, label in label_of.items():
        if line in out:
            continue
        # nouvelle dimension : acceptée si le début du libellé est celui des lignes reconnues
        head = next((p for p in sorted(prefixes, key=len, reverse=True) if label.startswith(p) and len(label) > len(p)), None)
        if head:
            out[line] = label[len(head):].strip()
        elif "" in known and label in {p.rstrip(SEPARATORS) for p in prefixes}:
            out[line] = ""
        else:
            errors.append((line, f"dimension introuvable dans « {label} » : ajouter la colonne « dimension »"))
    return out, errors


def import_rows(rows, dry_run=False, user=None, stop_on_error=False, only_create=False):
    """`only_create` : ajoute les valeurs absentes sans jamais toucher à une valeur existante."""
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
            freq, dt = parse_period(r.get("periode"), r.get("type_periode"))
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
                # verrou : deux imports simultanés du même indicateur passent l'un après l'autre (pas de doublon)
                metric = Metric.objects.select_for_update().filter(slug=code).first()
                # une note commune à toutes les lignes d'un NOUVEL indicateur devient sa description ;
                # sinon chaque note reste sur sa valeur
                notes = {str(it[5].get("note") or "").strip() for it in items}
                metric_note = notes.pop() if metric is None and len(items) > 1 and len(notes) == 1 else ""
                freqs = defaultdict(int)
                for it in items:
                    freqs[it[2]] += 1
                meta = {
                    "name": name[:255],
                    "unit": str(first.get("unite") or "").strip()[:80],
                    "source": str(first.get("source") or "").strip()[:500],
                    "source_url": str(first.get("source_url") or "").strip()[:500],
                    "comment": str(first.get("description") or "").strip() or metric_note,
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
                values = list(MetricValue.objects.filter(metric=metric).order_by("updated_at", "pk"))
                existing = {(*period_key(mv.frequency, mv.frequency_value), mv.dimension): mv for mv in values}
                # anciennes valeurs « liste » : un point par libellé, à corriger sur place et non à dupliquer
                in_list = {}
                for mv in values:
                    v = mv.data.get("value") if isinstance(mv.data, dict) else None
                    for item in v if isinstance(v, list) else []:
                        if isinstance(item, dict) and "label" in item:
                            in_list[(*period_key(mv.frequency, mv.frequency_value), str(item["label"]))] = (mv, item)

                known_dims, dim_errors = (None, [])
                if values and not explicit_dim:
                    known_dims, dim_errors = _dimensions_of_existing(items, _known_dimensions(values))
                    report.errors.extend(dim_errors)
                for (line, _c, freq, dt, val, r) in items:
                    if explicit_dim:
                        dim = str(r.get("dimension") or "").strip()
                    elif known_dims is not None:
                        if line not in known_dims:
                            continue  # ligne rejetée, déjà signalée
                        dim = known_dims[line]
                    elif derive_dim:
                        label = str(r.get("indicateur") or "").strip()
                        # on ne retire les séparateurs qu'en tête : « 2001:4320:: » garde ses « :: »
                        dim = label[len(prefix):].lstrip(SEPARATORS).rstrip() if prefix and label.startswith(prefix) else label
                    else:
                        dim = ""
                    dim = dim[:120]
                    note = str(r.get("note") or "").strip()
                    if note and note in (metric_note, (metric.comment or "").strip()):
                        note = ""  # déjà portée par la description de l'indicateur
                    if (freq, dt, dim) in in_list and (freq, dt, dim) not in existing:
                        mv, item = in_list[(freq, dt, dim)]
                        if item.get("value") != val:
                            item["value"] = val
                            mv.save()
                            report.values_updated += 1
                        else:
                            report.values_unchanged += 1
                        continue
                    mv = existing.get((freq, dt, dim))
                    if mv is None:
                        mv = MetricValue.objects.create(
                            metric=metric, frequency=freq, frequency_value=dt, dimension=dim,
                            data={"value": val}, note=note, created_by=user,
                        )
                        existing[(freq, dt, dim)] = mv
                        report.values_created += 1
                    elif only_create:
                        report.values_unchanged += 1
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
