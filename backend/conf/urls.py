"""metric URL Configuration

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/3.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.contrib import admin
from django.http import Http404, JsonResponse
from django.urls import include, path, re_path
from rest_framework_simplejwt.views import TokenVerifyView
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
    SpectacularRedocView,
)

import metricapi.urls
from health_check.views import HealthCheckView
from redis.asyncio import Redis  # le contrôle Redis de django-health-check 4 est asynchrone
from metricapi.admin_mfa import admin_login
from metricapi.auth_views import LogoutView, MfaLoginView, MfaResendView, MfaVerifyView, RefreshView

# Administration : adresse non standard (DJANGO_ADMIN_URL) et connexion avec code par e-mail
admin.site.login = admin_login
admin.site.site_header = "Internet.bj · administration"
admin.site.site_title = "Internet.bj"


def staff_or_404(view):
    """Réservé à l'équipe. Réponse 404 sinon : une redirection vers la connexion révélerait l'adresse de l'administration."""

    def wrapped(request, *args, **kwargs):
        if not (request.user.is_active and request.user.is_staff):
            raise Http404
        return view(request, *args, **kwargs)

    return wrapped


# Contrôles de /api/health/ (django-health-check 4)
HEALTH_CHECKS = [
    "health_check.checks.Database",
    "health_check.checks.Cache",
    "health_check.checks.Storage",
    "health_check.contrib.celery.Ping",
    "health_check.contrib.psutil.Disk",
    "health_check.contrib.psutil.Memory",
    ("health_check.contrib.redis.Redis", {"client_factory": lambda: Redis.from_url(settings.REDIS_URL)}),
]

urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path("api/v2/", include("metricapi.urls_v2", namespace="v2")),
    path("api/", include(metricapi.urls)),
    path("api/mesures/", include(("mesureapi.urls", "mesure"), namespace="mesure")),
    # Connexion au site : mot de passe puis code e-mail. Les routes JWT de djoser ne sont PAS incluses :
    # son motif « ^jwt/create/? » répondait aussi à « /auth/jwt/create » (sans slash) et délivrait
    # des jetons sans code. Chaque route est donc déclarée ici, ancrée des deux côtés.
    re_path(r"^auth/jwt/create/?$", MfaLoginView.as_view(), name="jwt-create"),
    re_path(r"^auth/jwt/verify-code/?$", MfaVerifyView.as_view(), name="jwt-verify-code"),
    re_path(r"^auth/jwt/resend-code/?$", MfaResendView.as_view(), name="jwt-resend-code"),
    re_path(r"^auth/jwt/refresh/?$", RefreshView.as_view(), name="jwt-refresh"),
    # déconnexion : le jeton de rafraîchissement est mis en liste noire
    re_path(r"^auth/jwt/logout/?$", LogoutView.as_view(), name="jwt-logout"),
    re_path(r"^auth/jwt/verify/?$", TokenVerifyView.as_view(), name="jwt-verify"),
    path("auth/", include("metricapi.auth_urls")),  # djoser (comptes) + limites sur inscription et réinitialisation
    # santé détaillée (base, Redis, Celery, disque, mémoire) : réservée à l'équipe
    path("api/health/", staff_or_404(HealthCheckView.as_view(checks=HEALTH_CHECKS)), name="health_check_home"),
    # sonde publique minimale pour Traefik / la supervision externe
    path("api/ping/", lambda request: JsonResponse({"status": "ok"}), name="ping"),
    # url(r"^auth/", include("djoser.urls.authtoken")),
]

if not settings.DISABLE_DOC:
    urlpatterns += [
        path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
        # Optional UI:
        path(
            "api/schema/swagger-ui/",
            SpectacularSwaggerView.as_view(url_name="schema"),
            name="swagger-ui",
        ),
        path(
            "api/schema/redoc/",
            SpectacularRedocView.as_view(url_name="schema"),
            name="redoc",
        ),
    ]
