"""Journal des événements de sécurité (connexion, codes, blocages, réinitialisations).

Logger « security » : une ligne par événement, sans mot de passe, code, jeton ni adresse IP en
clair (empreinte HMAC courte, suffisante pour rapprocher les événements d'une même origine).
"""
import hashlib
import hmac
import logging

from django.conf import settings

from conf.throttling import network_key

logger = logging.getLogger("security")


def client_ip(request):
    """IP du client : Traefik (seul proxy) l'ajoute EN DERNIER ; les valeurs envoyées avant par le client sont ignorées."""
    fwd = request.META.get("HTTP_X_FORWARDED_FOR", "")
    return (fwd.split(",")[-1].strip() if fwd else request.META.get("REMOTE_ADDR", "")) or ""


def origin(request):
    ip = network_key(client_ip(request))
    return hmac.new(settings.SECRET_KEY.encode(), f"secu:{ip}".encode(), hashlib.sha256).hexdigest()[:12] if ip else "?"


def log_event(event, request=None, user=None, level=logging.WARNING, **extra):
    parts = [f"event={event}"]
    if user is not None:
        parts.append(f"user_id={getattr(user, 'pk', user)}")
    if request is not None:
        parts.append(f"origin={origin(request)}")
    # repr() : pas de saut de ligne injecté dans le journal
    parts += [f"{k}={str(v)[:150]!r}" for k, v in extra.items()]
    logger.log(level, " ".join(parts))
