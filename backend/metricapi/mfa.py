"""Double authentification par code envoyé par e-mail (admin et connexion au site).

Après un mot de passe correct, un code à 6 chiffres est envoyé à l'adresse du compte. La connexion
n'est accordée qu'avec ce code :
- valable MFA_CODE_TTL secondes, à usage unique (consommation atomique) ;
- MFA_MAX_ATTEMPTS essais par défi (compteur atomique, même en requêtes parallèles) ;
- un seul défi actif par compte : un nouveau code annule le précédent ;
- au plus MFA_MAX_CHALLENGES_PER_HOUR codes envoyés par compte et par heure ;
- MFA_MAX_FAILURES_PER_HOUR codes faux par compte et par heure, toutes IP confondues, bloquent
  le compte pendant une heure.
Seule une empreinte HMAC du code est gardée (cache Redis), jamais le code lui-même.
"""
import hashlib
import hmac
import secrets

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.mail import send_mail

CODE_TTL = getattr(settings, "MFA_CODE_TTL", 600)
MAX_ATTEMPTS = getattr(settings, "MFA_MAX_ATTEMPTS", 5)
MAX_CHALLENGES_PER_HOUR = getattr(settings, "MFA_MAX_CHALLENGES_PER_HOUR", 5)
MAX_FAILURES_PER_HOUR = getattr(settings, "MFA_MAX_FAILURES_PER_HOUR", 10)
PREFIX = "mfa:challenge:"
HOUR = 3600


class MfaLocked(Exception):
    """Trop de codes faux ou trop de codes demandés pour ce compte : réessayer plus tard."""


def enabled():
    return getattr(settings, "MFA_ENABLED", True)


def challenge_user_id(challenge: str, purpose: str):
    """Compte visé par un défi en cours, ou None (défi absent, expiré ou d'un autre usage)."""
    data = cache.get(PREFIX + (challenge or ""))
    return data["user_id"] if data and data.get("purpose") == purpose else None


def _digest(code: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), code.encode(), hashlib.sha256).hexdigest()


def _incr(key: str, ttl: int) -> int:
    """Compteur atomique (INCR Redis) ; créé à 0 avec une durée de vie s'il n'existe pas."""
    cache.add(key, 0, ttl)
    try:
        return cache.incr(key)
    except ValueError:  # expiré entre add et incr
        cache.add(key, 1, ttl)
        return 1


def mask_email(email: str) -> str:
    """j***e@g***.com : assez pour reconnaître son adresse, pas pour la lire."""
    if "@" not in (email or ""):
        return ""
    name, domain = email.split("@", 1)
    host, _, tld = domain.rpartition(".")
    m = lambda s: (s[0] + "***" + (s[-1] if len(s) > 2 else "")) if s else ""  # noqa: E731
    return f"{m(name)}@{m(host)}.{tld}" if host else f"{m(name)}@{domain}"


def is_locked(user) -> bool:
    return (cache.get(f"mfa:fail:{user.pk}") or 0) >= MAX_FAILURES_PER_HOUR


def start_challenge(user, purpose: str) -> str:
    """Crée un défi pour `user`, envoie le code par e-mail, retourne l'identifiant du défi."""
    if not user.email:
        raise ValueError("Ce compte n'a pas d'adresse e-mail : la double authentification est impossible.")
    if is_locked(user) or _incr(f"mfa:sent:{user.pk}", HOUR) > MAX_CHALLENGES_PER_HOUR:
        raise MfaLocked("Trop de tentatives pour ce compte. Réessayez dans une heure.")
    code = f"{secrets.randbelow(10**6):06d}"
    challenge = secrets.token_urlsafe(32)
    # un seul défi actif par compte : l'ancien code ne vaut plus rien
    previous = cache.get(f"mfa:active:{user.pk}")
    if previous:
        cache.delete_many([PREFIX + previous, PREFIX + previous + ":n"])
    cache.set(PREFIX + challenge, {"user_id": user.pk, "digest": _digest(code), "purpose": purpose}, CODE_TTL)
    cache.set(f"mfa:active:{user.pk}", challenge, CODE_TTL)
    minutes = CODE_TTL // 60
    site = getattr(settings, "SITE_TITLE", "Internet.bj")
    send_mail(
        subject=f"{site} : votre code de connexion",
        message=(
            f"Bonjour,\n\nVotre code de connexion à {site} : {code}\n\n"
            f"Il est valable {minutes} minutes et ne sert qu'une fois.\n"
            "Si vous n'êtes pas à l'origine de cette demande, changez votre mot de passe : "
            "quelqu'un le connaît.\n"
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )
    return challenge


def resend_challenge(challenge: str, purpose: str):
    """Nouveau code pour le même compte, sans redemander le mot de passe. Retourne (user, nouveau défi)."""
    data = cache.get(PREFIX + (challenge or ""))
    if not data or data.get("purpose") != purpose:
        return None, None
    user = get_user_model().objects.filter(pk=data["user_id"], is_active=True).first()
    if not user:
        return None, None
    return user, start_challenge(user, purpose)


def verify_challenge(challenge: str, code: str, purpose: str):
    """Retourne l'utilisateur si le code est bon ; None sinon (le défi expire après trop d'essais)."""
    key = PREFIX + (challenge or "")
    data = cache.get(key)
    if not data or data.get("purpose") != purpose:
        return None
    user_id = data["user_id"]
    if (cache.get(f"mfa:fail:{user_id}") or 0) >= MAX_FAILURES_PER_HOUR:
        cache.delete(key)
        return None
    # compteur d'essais incrémenté AVANT la comparaison : des requêtes parallèles ne passent pas la limite
    if _incr(key + ":n", CODE_TTL) > MAX_ATTEMPTS:
        cache.delete_many([key, key + ":n"])
        return None
    if not hmac.compare_digest(data["digest"], _digest((code or "").strip())):
        _incr(f"mfa:fail:{user_id}", HOUR)
        return None
    # usage unique : seule la requête qui supprime effectivement le défi l'emporte
    if not cache.delete(key):
        return None
    cache.delete_many([key + ":n", f"mfa:active:{user_id}"])
    return get_user_model().objects.filter(pk=user_id, is_active=True).first()
