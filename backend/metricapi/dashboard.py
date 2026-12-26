"""Tableau de bord de l'administration (thème Unfold) : chiffres clés, santé, synchronisations,
tâches planifiées, mesures. Appelé par UNFOLD["DASHBOARD_CALLBACK"] à chaque affichage de l'accueil.
"""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db.models import Count, Max
from django.db.models.functions import TruncDate
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import timezone
from django.utils.formats import date_format
from django.utils.html import format_html
from django.utils.safestring import mark_safe

# Sources synchronisées automatiquement : (code du journal, nom, périodicité, retard toléré en jours)
SOURCES = [
    ("afrinic", "AFRINIC", "chaque lundi", 8),
    ("peeringdb", "PeeringDB", "chaque lundi", 8),
    ("pulse", "Internet Society Pulse", "le 2 du mois", 35),
    ("banque_mondiale", "Banque mondiale / UIT", "le 3 du mois", 35),
]


def environment_callback(request):
    """Bandeau d'environnement en haut de l'administration."""
    if getattr(settings, "PRODUCTION", False):
        return ["Production", "danger"]
    return ["Développement", "warning"]


def label(text, variant="default"):
    return render_to_string("unfold/helpers/label.html", {"text": text, "variant": variant})


def when(dt):
    return date_format(timezone.localtime(dt), "j M Y H:i") if dt else "—"


def _health():
    """Contrôles rapides, gardés 60 s en cache pour ne pas ralentir l'accueil."""
    data = cache.get("admin:dashboard:health")
    if data:
        return data
    checks = []
    try:
        cache.set("admin:dashboard:ping", 1, 5)
        ok = cache.get("admin:dashboard:ping") == 1
        checks.append(("Cache Redis", ok, "joignable" if ok else "lecture impossible"))
    except Exception as exc:  # noqa: BLE001
        checks.append(("Cache Redis", False, str(exc)[:80]))
    try:
        from conf.celery import app

        replies = app.control.ping(timeout=1.0) or []
        checks.append(("Workers Celery", bool(replies), f"{len(replies)} actif(s)" if replies else "aucun worker"))
    except Exception as exc:  # noqa: BLE001
        checks.append(("Workers Celery", False, str(exc)[:80]))
    host = getattr(settings, "EMAIL_HOST", "")
    test_box = host in ("mailpit", "localhost", "127.0.0.1")
    checks.append(("Envoi d'e-mails", not test_box, f"{host} (boîte de test locale)" if test_box else host))
    checks.append(("Double authentification", getattr(settings, "MFA_ENABLED", False),
                   "code par e-mail" if getattr(settings, "MFA_ENABLED", False) else "désactivée"))
    data = [{"name": n, "ok": ok, "detail": d} for n, ok, d in checks]
    cache.set("admin:dashboard:health", data, 60)
    return data


def dashboard_callback(request, context):
    from django_celery_beat.models import PeriodicTask

    from mesureapi.models import Measurement
    from metricapi.admin import _is_stale
    from metricapi.api_v2 import catalog_metrics
    from metricapi.models import ImportLog, Metric, MetricValue, Milestone

    now = timezone.now()
    User = get_user_model()

    # --- chiffres clés
    catalog = catalog_metrics()
    metrics = Metric.objects.filter(pk__in=catalog.values("pk")).annotate(_last=Max("metric_values__frequency_value"))
    stale = [m for m in metrics if _is_stale(m)]
    measures_30 = Measurement.objects.filter(measured_at__gte=now - timedelta(days=30), is_valid=True)
    kpis = [
        {"title": "Indicateurs publiés", "value": catalog.count(), "footer": f"{MetricValue.objects.count():,} valeurs".replace(",", " "),
         "href": reverse("admin:metricapi_metric_changelist"), "icon": "monitoring"},
        {"title": "À mettre à jour", "value": len(stale), "footer": "selon la fréquence de chaque indicateur",
         "href": reverse("admin:metricapi_metric_changelist") + "?fraicheur=a_mettre_a_jour", "icon": "update"},
        {"title": "Mesures (30 jours)", "value": measures_30.count(),
         "footer": f"{Measurement.objects.count()} au total", "href": reverse("admin:mesureapi_measurement_changelist"),
         "icon": "speed"},
        {"title": "Comptes actifs", "value": User.objects.filter(is_active=True).count(),
         "footer": f"{User.objects.filter(is_staff=True).count()} administrateur(s)",
         "href": reverse("admin:auth_user_changelist"), "icon": "group"},
        {"title": "Jalons de l'histoire", "value": Milestone.objects.filter(is_published=True).count(),
         "footer": "page Histoire", "href": reverse("admin:metricapi_milestone_changelist"), "icon": "timeline"},
    ]

    # --- synchronisations : dernier passage de chaque source
    sync_rows = []
    for code, name, period, tolerance in SOURCES:
        last = ImportLog.objects.filter(filename=f"auto:{code}").order_by("-created_at").first()
        if not last:
            state = label("jamais lancée", "warning")
        elif last.errors:
            state = label(f"{last.errors} erreur(s)", "danger")
        elif now - last.created_at > timedelta(days=tolerance):
            state = label("en retard", "warning")
        else:
            state = label("à jour", "success")
        detail = f"{last.values_created} créée(s), {last.values_updated} mise(s) à jour" if last else "—"
        sync_rows.append([name, period, when(last.created_at if last else None), detail, mark_safe(state)])  # nosemgrep : gabarit Django, texte échappé

    # --- tâches planifiées (django-celery-beat)
    task_rows = []
    for t in PeriodicTask.objects.select_related("crontab", "interval").order_by("name"):
        sched = str(t.crontab or t.interval or t.clocked or t.solar or "—")
        task_rows.append([
            format_html('<a class="text-primary-600 hover:underline" href="{}">{}</a>',
                        reverse("admin:django_celery_beat_periodictask_change", args=[t.pk]), t.name),
            sched,
            when(t.last_run_at),
            t.total_run_count,
            mark_safe(label("active", "success") if t.enabled else label("désactivée", "default")),  # nosemgrep : gabarit Django, texte échappé
        ])

    # --- mesures par jour sur 30 jours (barre de suivi)
    per_day = dict(
        measures_30.annotate(day=TruncDate("measured_at")).values("day").annotate(n=Count("id")).values_list("day", "n")
    )
    peak = max(per_day.values(), default=0)
    tracker = []
    for i in range(29, -1, -1):
        day = (now - timedelta(days=i)).date()
        n = per_day.get(day, 0)
        shade = ("bg-primary-300" if n < peak / 2 else "bg-primary-600") if n else "bg-base-200 dark:bg-base-700"
        tracker.append({"color": shade, "tooltip": f"{date_format(day, 'j M')} : {n} mesure(s)"})
    by_kind = list(measures_30.values("kind").annotate(n=Count("id")).order_by("-n"))
    located = measures_30.exclude(commune=None).count()
    gps = measures_30.filter(location_source="gps").count()

    # --- derniers imports
    import_rows = [
        [when(log.created_at), log.filename, log.rows, log.values_created + log.values_updated,
         mark_safe(label(f"{log.errors} erreur(s)", "danger") if log.errors else label("ok", "success"))]  # nosemgrep : gabarit Django, texte échappé
        for log in ImportLog.objects.order_by("-created_at")[:6]
    ]

    context.update(
        {
            "kpis": kpis,
            "health": _health(),
            "sync_table": {"headers": ["Source", "Fréquence", "Dernier passage", "Résultat", "État"], "rows": sync_rows},
            "task_table": {"headers": ["Tâche", "Planification (UTC)", "Dernière exécution", "Exécutions", "État"],
                           "rows": task_rows},
            "import_table": {"headers": ["Date", "Fichier / source", "Lignes", "Valeurs", "État"], "rows": import_rows},
            "tracker": tracker,
            "measures_by_kind": by_kind,
            "measures_located": located,
            "measures_gps": gps,
            "measures_total_30": measures_30.count(),
            "stale_metrics": [{"pk": m.pk, "name": m.name, "last": m._last} for m in stale[:8]],
            "links": {
                "health": "/api/health/",
                "api_docs": "/api/schema/swagger-ui/",
                "periodic": reverse("admin:django_celery_beat_periodictask_changelist"),
                "import": reverse("admin:metricapi_metric_import_values") if _has_url("admin:metricapi_metric_import_values") else "",
            },
        }
    )
    return context


def _has_url(name):
    try:
        reverse(name)
        return True
    except Exception:  # noqa: BLE001
        return False
