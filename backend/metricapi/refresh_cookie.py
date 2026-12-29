"""Jeton de rafraîchissement dans un cookie HttpOnly (illisible par le JavaScript de la page).

Le site envoie l'en-tête « X-Requested-With: internetbj ». Cet en-tête non standard impose une
vérification CORS préalable : un site tiers ne peut donc pas utiliser le cookie à l'insu du
visiteur (CSRF). Sans cet en-tête, le comportement classique est conservé (jeton dans le corps).
"""
from django.conf import settings
from rest_framework_simplejwt.settings import api_settings as jwt_settings

NAME = "ibj_refresh"
PATH = "/auth/jwt/"
HEADER_VALUE = "internetbj"


def wants_cookie(request):
    return request.headers.get("X-Requested-With", "") == HEADER_VALUE


def read(request):
    """Jeton du cookie, seulement si la requête vient de notre site (en-tête présent)."""
    return request.COOKIES.get(NAME, "") if wants_cookie(request) else ""


def move_to_cookie(request, response):
    """Déplace `refresh` du corps de la réponse vers le cookie, si le client le demande."""
    if wants_cookie(request) and isinstance(response.data, dict) and response.data.get("refresh"):
        data = dict(response.data)
        response.set_cookie(
            NAME, data.pop("refresh"), max_age=int(jwt_settings.REFRESH_TOKEN_LIFETIME.total_seconds()),
            path=PATH, httponly=True, secure=settings.PRODUCTION, samesite="Lax",
        )
        response.data = data
    return response


def clear(response):
    response.delete_cookie(NAME, path=PATH, samesite="Lax")
    return response
