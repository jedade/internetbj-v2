"""API v2 des indicateurs : catalogue, séries, chiffres clés par année, santé globale, export.

Toutes les routes sont en lecture publique (indicateurs actifs et publics uniquement) et mises en
cache. Le cache est invalidé automatiquement dès qu'un thème, un indicateur ou une valeur change
(voir `bump_data_version`, branché sur les signaux dans signals.py).
"""
import csv
import hashlib
import json
import io
from collections import defaultdict

from django.core.cache import cache
from django.db import transaction
from django.db.models import Count, Exists, F, Max, Min, OuterRef, Q
from django.db.models.functions import ExtractYear
from django.http import HttpResponse
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from conf.throttling import IPRateThrottle
from metricapi.constants import FREQUENCIES, PILLARS, VISIBILITY
from metricapi.importers import MAX_YEAR, MIN_YEAR, period_key, period_label
from metricapi.models import Category, Metric, MetricValue, Milestone
from metricapi.safe_export import safe_cell

CACHE_TTL = 60 * 30
VERSION_KEY = "metricapi:v2:data_version"
MAX_SERIES = 25
EXCLUDED_SLUGS = {"speedtests"}  # mesures brutes : exposées par l'API des mesures


def bump_data_version(*args, **kwargs):
    try:
        cache.incr(VERSION_KEY)
    except ValueError:
        cache.set(VERSION_KEY, 2, None)


def bump_on_commit(*args, **kwargs):
    """Signal de modification : le cache change de version APRÈS l'enregistrement effectif, une fois par transaction.

    Avant le commit, une lecture simultanée remettrait l'ancien état en cache sous la nouvelle version.
    Une transaction annulée (simulation d'import) ne vide rien.
    """
    connection = transaction.get_connection()
    if any(entry[1] is bump_data_version for entry in connection.run_on_commit):
        return
    transaction.on_commit(bump_data_version)


def _cached(key, builder, cacheable=None):
    """Cache versionné. La clé est l'empreinte des paramètres exacts (None ≠ « None ») :
    un paramètre ne peut pas faire servir une réponse vide sous la clé d'une requête normale.
    `cacheable(données)` faux : réponse non gardée (paramètres libres sans résultat, qui rempliraient Redis)."""
    version = cache.get(VERSION_KEY) or 1
    digest = hashlib.sha256(json.dumps(key, default=str, ensure_ascii=False).encode()).hexdigest()
    full = f"metricapi:v2:{version}:{digest}"
    data = cache.get(full)
    if data is None:
        data = builder()
        if cacheable is None or cacheable(data):
            cache.set(full, data, CACHE_TTL)
    return data


def public_metrics():
    return (
        Metric.objects.filter(is_active=True, visibility=VISIBILITY.PUBLIC)
        .exclude(slug__in=EXCLUDED_SLUGS)
        .exclude(slug__isnull=True)
        .select_related("category")
    )


def catalog_metrics():
    """Indicateurs du catalogue v2 : publics, rattachés à un thème qui a un domaine, et avec des données.

    Les catégories historiques (sans domaine) et les indicateurs vides restent accessibles
    par leur code (séries, API v1, Superset) mais ne sont plus listés.
    """
    has_values = Exists(MetricValue.objects.filter(metric=OuterRef("pk")))
    return public_metrics().filter(category__pillar__gt="").filter(has_values)


def _int(v, default=None):
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def year_param(request, name):
    """Année facultative ; hors limites, erreur 400 explicite (et non une erreur 500 de date)."""
    value = _int(request.query_params.get(name))
    if value is not None and not MIN_YEAR <= value <= MAX_YEAR:
        raise ValidationError({name: f"année attendue entre {MIN_YEAR} et {MAX_YEAR}"})
    return value


def explode(mv):
    """Transforme une MetricValue en points (dimension, valeur numérique).

    - {"value": 12}                         → [("", 12)] ou [(mv.dimension, 12)]
    - {"value": [{"label": "MTN", "value": 3}, …]} (anciens types « liste ») → un point par label
    - autres formes (objets, textes) : ignorées pour les séries
    """
    v = mv.data.get("value") if isinstance(mv.data, dict) else None
    if isinstance(v, bool):
        return [(mv.dimension, int(v))]
    if isinstance(v, (int, float)):
        return [(mv.dimension, v)]
    if isinstance(v, str):
        try:
            return [(mv.dimension, float(v.replace(",", ".")))]
        except ValueError:
            return []
    if isinstance(v, list):
        out = []
        for item in v:
            if isinstance(item, dict) and isinstance(item.get("value"), (int, float)) and not isinstance(item.get("value"), bool):
                out.append((str(item.get("label", "")), item["value"]))
        return out
    return []


def metric_meta(m):
    return {
        "slug": m.slug,
        "name": m.name,
        "theme": {"slug": m.category.slug, "name": m.category.name} if m.category else None,
        "pillar": m.category.pillar if m.category else "",
        "group": m.group,
        "unit": m.unit,
        "description": m.comment or "",
        "source": m.source,
        "source_url": m.source_url,
        "chart_type": m.chart_type,
        "dimension_label": m.dimension_label,
        "headline_dimension": m.headline_dimension,
        "frequency": m.min_frequency,
        "is_featured": m.is_featured,
        "featured_order": m.featured_order,
        "order": m.order,
        "health": None
        if m.higher_is_better is None
        else {
            "higher_is_better": m.higher_is_better,
            "good": m.health_good,
            "fair": m.health_fair,
            "reference": m.health_reference,
        },
    }


def point(mv, dim, value):
    return {
        "period": period_label(mv.frequency, mv.frequency_value),
        "date": mv.frequency_value.date().isoformat(),
        "year": mv.frequency_value.year,
        "frequency": mv.frequency,
        "dimension": dim,
        "value": value,
        **({"note": mv.note} if mv.note else {}),
    }


def _values_qs(metric_ids, year_from=None, year_to=None, frequency=None, dimension=None):
    qs = MetricValue.objects.filter(metric_id__in=metric_ids).order_by("frequency_value", "dimension")
    if year_from:
        qs = qs.filter(frequency_value__year__gte=year_from)
    if year_to:
        qs = qs.filter(frequency_value__year__lte=year_to)
    if frequency:
        qs = qs.filter(frequency=frequency)
    if dimension is not None:
        qs = qs.filter(dimension=dimension)
    return qs


class PublicThrottle(IPRateThrottle):
    scope = "v2_public"
    rate = "300/min"


class ExportThrottle(IPRateThrottle):
    scope = "v2_export"
    rate = "20/min"


def slug_list(raw, limit=MAX_SERIES):
    """Liste de codes d'indicateurs : dédoublonnée et plafonnée."""
    out = []
    for s in (raw or "").split(","):
        s = s.strip()[:100]
        if s and s not in out:
            out.append(s)
    return out[:limit]


class _Public(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicThrottle]


class ThemesView(_Public):
    """Thèmes (catégories) ayant au moins un indicateur public, avec leur nombre d'indicateurs."""

    def get(self, request):
        def build():
            counts = dict(catalog_metrics().values("category_id").annotate(n=Count("id")).values_list("category_id", "n"))
            qs = Category.objects.filter(pk__in=counts).order_by("order", "name")
            return [
                {"slug": c.slug, "name": c.name, "description": c.description, "pillar": c.pillar, "metrics": counts[c.pk]}
                for c in qs
            ]

        return Response(_cached("themes", build))


class CatalogView(_Public):
    @extend_schema(
        parameters=[
            OpenApiParameter("theme", str, description="slug du thème"),
            OpenApiParameter("q", str, description="recherche dans le nom, le slug ou la source"),
            OpenApiParameter("featured", int, description="1 : uniquement les chiffres clés"),
        ]
    )
    def get(self, request):
        theme = request.query_params.get("theme") or ""
        q = (request.query_params.get("q") or "").strip()[:80]
        featured = request.query_params.get("featured") == "1"

        def build():
            qs = catalog_metrics()
            if theme:
                qs = qs.filter(category__slug=theme)
            if q:
                qs = qs.filter(Q(name__icontains=q) | Q(slug__icontains=q) | Q(source__icontains=q))
            if featured:
                qs = qs.filter(is_featured=True)
            qs = qs.annotate(
                n_values=Count("metric_values"),
                first=Min("metric_values__frequency_value"),
                last=Max("metric_values__frequency_value"),
            ).order_by("category__order", "category__name", "group", "order", "name")
            dims = defaultdict(set)
            for mid, d in MetricValue.objects.filter(metric__in=qs).exclude(dimension="").values_list("metric_id", "dimension").distinct():
                dims[mid].add(d)
            out = []
            for m in qs:
                item = metric_meta(m)
                item.update(
                    {
                        "values_count": m.n_values,
                        "first_year": m.first.year if m.first else None,
                        "last_year": m.last.year if m.last else None,
                        "dimensions": sorted(dims.get(m.id, [])),
                    }
                )
                out.append(item)
            return out

        if q:
            return Response(build())  # recherche libre : pas de mise en cache
        return Response(_cached(["catalog", theme[:100], featured], build, cacheable=bool))


class MetricDetailView(_Public):
    """Un indicateur avec toutes ses valeurs."""

    def get(self, request, slug):
        def build():
            m = public_metrics().filter(slug=slug).first()
            if not m:
                return None
            pts = [point(mv, d, v) for mv in _values_qs([m.id]) for d, v in explode(mv)]
            return {**metric_meta(m), "points": pts}

        data = _cached(f"metric:{slug}", build)
        if data is None:
            return Response({"detail": f"Indicateur « {slug} » introuvable"}, status=404)
        return Response(data)


class SeriesView(_Public):
    @extend_schema(
        parameters=[
            OpenApiParameter("metrics", str, required=True, description="slugs séparés par des virgules"),
            OpenApiParameter("from", int, description="première année"),
            OpenApiParameter("to", int, description="dernière année"),
            OpenApiParameter("frequency", str, description="year, quater, month…"),
            OpenApiParameter("dimension", str, description="filtrer une dimension (vide = valeurs globales)"),
        ]
    )
    def get(self, request):
        slugs = slug_list(request.query_params.get("metrics"))
        if not slugs:
            return Response({"detail": "Paramètre « metrics » obligatoire"}, status=400)
        y1, y2 = year_param(request, "from"), year_param(request, "to")
        freq = request.query_params.get("frequency") or None
        if freq is not None and freq not in FREQUENCIES.values:
            return Response({"detail": "Paramètre « frequency » inconnu"}, status=400)
        dim = request.query_params.get("dimension")
        dim = dim[:120] if dim is not None else None

        def build():
            metrics = {m.id: m for m in public_metrics().filter(slug__in=slugs)}
            out = {m.slug: {**metric_meta(m), "points": []} for m in metrics.values()}
            for mv in _values_qs(list(metrics), y1, y2, freq, dim):
                for d, v in explode(mv):
                    out[metrics[mv.metric_id].slug]["points"].append(point(mv, d, v))
            return {"series": [out[s] for s in slugs if s in out], "missing": [s for s in slugs if s not in out]}

        return Response(
            _cached(["series", slugs, y1, y2, freq, dim], build, cacheable=lambda d: any(s["points"] for s in d["series"]))
        )


class YearsView(_Public):
    """Années pour lesquelles des données existent (toutes, ou pour une liste d'indicateurs)."""

    def get(self, request):
        slugs = slug_list(request.query_params.get("metrics"))

        def build():
            qs = MetricValue.objects.filter(metric__in=public_metrics())
            if slugs:
                qs = qs.filter(metric__slug__in=slugs)
            return sorted(set(qs.annotate(_y=ExtractYear("frequency_value")).order_by().values_list("_y", flat=True).distinct()))

        return Response(_cached(["years", slugs], build, cacheable=bool))


def _one_year_earlier(current, other):
    """`other` est-elle la même période que `current`, un an plus tôt ?"""
    if other.frequency != current.frequency or other.frequency_value.year != current.frequency_value.year - 1:
        return False
    a = period_key(current.frequency, current.frequency_value)[1]
    b = period_key(other.frequency, other.frequency_value)[1]
    return a.month == b.month


def _latest_values(metrics, year):
    """Dernière valeur globale (sans dimension) de chaque indicateur jusqu'à l'année donnée,
    et la valeur de même période un an plus tôt pour calculer l'évolution."""
    out = {}
    qs = MetricValue.objects.filter(metric__in=metrics, dimension=F("metric__headline_dimension")).order_by(
        "metric_id", "-frequency_value"
    )
    if year:
        qs = qs.filter(frequency_value__year__lte=year)
    by_metric = defaultdict(list)
    for mv in qs:
        pts = explode(mv)
        if pts:
            by_metric[mv.metric_id].append((mv, pts[0][1]))
    for mid, rows in by_metric.items():
        mv, val = rows[0]
        prev = next(
            (
                (p, v)
                for p, v in rows[1:]
                if _one_year_earlier(mv, p)
            ),
            None,
        )
        out[mid] = {
            "value": val,
            "period": period_label(mv.frequency, mv.frequency_value),
            "year": mv.frequency_value.year,
            "is_stale": bool(year and mv.frequency_value.year < year),
            "previous": None if not prev else {"value": prev[1], "period": period_label(prev[0].frequency, prev[0].frequency_value)},
            "change_pct": None if not prev or not prev[1] else round((val - prev[1]) / abs(prev[1]) * 100, 1),
        }
    return out


class SnapshotView(_Public):
    @extend_schema(
        parameters=[
            OpenApiParameter("year", int, description="année de référence (défaut : la plus récente)"),
            OpenApiParameter("metrics", str, description="slugs ; défaut : indicateurs « chiffres clés »"),
        ]
    )
    def get(self, request):
        year = year_param(request, "year")
        slugs = slug_list(request.query_params.get("metrics"))

        def build():
            qs = public_metrics().filter(slug__in=slugs) if slugs else catalog_metrics().filter(is_featured=True)
            metrics = list(qs.order_by("featured_order", "order", "name") if not slugs else qs.order_by("order", "name"))
            latest = _latest_values(metrics, year)
            return {
                "year": year,
                "items": [{**metric_meta(m), "latest": latest.get(m.id)} for m in metrics],
            }

        return Response(_cached(["snapshot", year, slugs], build, cacheable=lambda d: bool(d["items"])))


class HealthView(_Public):
    @extend_schema(parameters=[OpenApiParameter("year", int, description="année de référence")])
    def get(self, request):
        year = year_param(request, "year")

        def build():
            return _health(year)

        return Response(_cached(f"health:{year}", build))


def _health(year):
    metrics = list(catalog_metrics().filter(higher_is_better__isnull=False).order_by("category__order", "order", "name"))
    latest = _latest_values(metrics, year)
    items, counts = [], {"good": 0, "fair": 0, "poor": 0, "unknown": 0}
    for m in metrics:
        lv = latest.get(m.id)
        status = m.health_status(lv["value"]) if lv else None
        counts[status or "unknown"] += 1
        items.append({**metric_meta(m), "latest": lv, "status": status})
    return {"year": year, "counts": counts, "items": items}


def overall_status(counts):
    """État d'un ensemble d'indicateurs : Bon = 2, Moyen = 1, Faible = 0 ; moyenne ramenée sur 100.

    Même convention que les indicateurs : ≥ 67 Bon, 34–66 Moyen, < 34 Faible.
    """
    rated = counts["good"] + counts["fair"] + counts["poor"]
    if not rated:
        return None, None
    score = round(100 * (2 * counts["good"] + counts["fair"]) / (2 * rated))
    return ("good" if score >= 67 else "fair" if score >= 34 else "poor"), score


class OverviewView(_Public):
    """« Le Bénin en bref » : un état et quelques chiffres par grand domaine, plus l'état global."""

    @extend_schema(parameters=[OpenApiParameter("year", int, description="année de référence")])
    def get(self, request):
        year = year_param(request, "year")

        def build():
            health = _health(year)
            themes = defaultdict(list)
            counts_by_theme = dict(catalog_metrics().values("category_id").annotate(n=Count("id")).values_list("category_id", "n"))
            for c in Category.objects.filter(pk__in=counts_by_theme).order_by("order", "name"):
                themes[c.pillar].append({"slug": c.slug, "name": c.name, "metrics": counts_by_theme[c.pk]})
            keys = {s for p in PILLARS for s in p["key_metrics"]}
            key_metrics = {m.slug: m for m in public_metrics().filter(slug__in=keys)}
            latest = _latest_values(list(key_metrics.values()), year)
            pillars = []
            for p in PILLARS:
                items = [it for it in health["items"] if it["pillar"] == p["slug"]]
                counts = {k: sum(1 for it in items if (it["status"] or "unknown") == k) for k in ("good", "fair", "poor", "unknown")}
                status, score = overall_status(counts)
                pillars.append(
                    {
                        "slug": p["slug"],
                        "name": p["name"],
                        "description": p["description"],
                        "status": status,
                        "score": score,
                        "counts": counts,
                        "themes": themes.get(p["slug"], []),
                        "key_metrics": [
                            {**metric_meta(key_metrics[s]), "latest": latest.get(key_metrics[s].id)}
                            for s in p["key_metrics"]
                            if s in key_metrics
                        ],
                    }
                )
            status, score = overall_status(health["counts"])
            return {"year": year, "status": status, "score": score, "counts": health["counts"], "pillars": pillars}

        return Response(_cached(f"overview:{year}", build))


EXPORT_COLUMNS = ["theme", "code", "indicateur", "unite", "periode", "type_periode", "dimension", "valeur", "source", "note", "description"]
FREQ_LABEL = {"year": "année", "quater": "trimestre", "month": "mois", "day": "jour", "week": "semaine", "hour": "heure", "none": "none"}


def export_rows(metrics, year_from=None, year_to=None):
    """Lignes au format long, réimportables telles quelles par `import_indicateurs`."""
    metrics = list(metrics)
    by_id = {m.id: m for m in metrics}
    rows = []
    for mv in _values_qs(list(by_id), year_from, year_to).order_by("metric__category__order", "metric__slug", "frequency_value", "dimension"):
        m = by_id[mv.metric_id]
        for d, v in explode(mv):
            rows.append(
                {
                    "theme": m.category.name if m.category else "",
                    "code": m.slug,
                    "indicateur": m.name,
                    "unite": m.unit,
                    "periode": mv.frequency_value.strftime("%Y-%m-%dT%H:%M")
                    if mv.frequency == FREQUENCIES.HOUR
                    else period_label(mv.frequency, mv.frequency_value),
                    "type_periode": FREQ_LABEL.get(mv.frequency, mv.frequency),
                    "dimension": d,
                    "valeur": v,
                    "source": m.source,
                    "note": mv.note or "",
                    "description": m.comment or "",
                }
            )
    return rows


def render_export(rows, fmt, filename="indicateurs_internet_bj"):
    if fmt == "json":
        return Response(rows)
    rows = [{k: safe_cell(v) for k, v in r.items()} for r in rows]
    if fmt == "xlsx":
        from openpyxl import Workbook
        from openpyxl.styles import Font

        wb = Workbook()
        ws = wb.active
        ws.title = "Donnees_long"
        ws.append(EXPORT_COLUMNS)
        for c in ws[1]:
            c.font = Font(bold=True)
        for r in rows:
            ws.append([r[k] for k in EXPORT_COLUMNS])
        ws.freeze_panes = "A2"
        buf = io.BytesIO()
        wb.save(buf)
        resp = HttpResponse(buf.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        resp["Content-Disposition"] = f'attachment; filename="{filename}.xlsx"'
        return resp
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=EXPORT_COLUMNS, delimiter=";")
    w.writeheader()
    w.writerows(rows)
    resp = HttpResponse("﻿" + buf.getvalue(), content_type="text/csv; charset=utf-8")
    resp["Content-Disposition"] = f'attachment; filename="{filename}.csv"'
    return resp


class ExportView(_Public):
    throttle_classes = [ExportThrottle]

    def perform_content_negotiation(self, request, force=False):
        # DRF interprète « ?format= » comme un choix de rendu ; ici c'est le format du fichier exporté.
        from rest_framework.renderers import JSONRenderer

        return JSONRenderer(), JSONRenderer.media_type

    @extend_schema(
        parameters=[
            OpenApiParameter("metrics", str, description="slugs séparés par des virgules"),
            OpenApiParameter("theme", str, description="slug du thème"),
            OpenApiParameter("from", int), OpenApiParameter("to", int),
            OpenApiParameter("format", str, description="csv (défaut), xlsx ou json"),
        ]
    )
    def get(self, request):
        slugs = slug_list(request.query_params.get("metrics"), limit=300)
        theme = request.query_params.get("theme")
        fmt = (request.query_params.get("format") or "csv").lower()
        if fmt not in ("csv", "xlsx", "json"):
            return Response({"detail": "format : csv, xlsx ou json"}, status=400)
        qs = public_metrics().filter(slug__in=slugs) if slugs else catalog_metrics()
        if theme:
            qs = qs.filter(category__slug=theme)
        rows = export_rows(qs, year_param(request, "from"), year_param(request, "to"))
        return render_export(rows, fmt)


class MilestonesView(_Public):
    """Jalons publiés de l'histoire d'Internet au Bénin, du plus ancien au plus récent.

    Filtres : `category`, `highlight=1` (temps forts seulement), `from` / `to` (années).
    """

    @extend_schema(
        parameters=[
            OpenApiParameter("category", str, description="Catégorie (connectivite, marche, regulation, …)"),
            OpenApiParameter("highlight", bool, description="Temps forts seulement"),
            OpenApiParameter("from", int),
            OpenApiParameter("to", int),
        ]
    )
    def get(self, request):
        category = request.query_params.get("category", "")
        if category and category not in dict(Milestone.CATEGORIES):
            raise ValidationError({"category": "catégorie inconnue"})
        highlight = request.query_params.get("highlight") in ("1", "true")
        y1 = year_param(request, "from")
        y2 = year_param(request, "to")

        def build():
            qs = Milestone.objects.filter(is_published=True).select_related("metric__category")
            if category:
                qs = qs.filter(category=category)
            if highlight:
                qs = qs.filter(is_highlight=True)
            if y1:
                qs = qs.filter(year__gte=y1)
            if y2:
                qs = qs.filter(year__lte=y2)
            public = set(public_metrics().values_list("id", flat=True))
            labels = dict(Milestone.CATEGORIES)
            return {
                "categories": [{"slug": k, "name": v} for k, v in Milestone.CATEGORIES],
                "items": [
                    {
                        "id": m.id,
                        "date": m.date,
                        "year": m.year,
                        "month": m.month,
                        "title": m.title,
                        "description": m.description,
                        "category": {"slug": m.category, "name": labels.get(m.category, m.category)},
                        "highlight": m.is_highlight,
                        "sources": m.sources,
                        "source_url": m.source_url,
                        "metric": {
                            "slug": m.metric.slug,
                            "name": m.metric.name,
                            "theme": m.metric.category.slug if m.metric.category else "",
                        }
                        if m.metric_id in public
                        else None,
                    }
                    for m in qs
                ],
            }

        return Response(_cached(f"milestones:{category}:{int(highlight)}:{y1}:{y2}", build))
