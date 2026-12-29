"""Réglages communs aux tests."""
import pytest


@pytest.fixture(autouse=True)
def _fast_and_isolated(settings):
    # hachage rapide (les comptes de test n'ont pas besoin d'un hachage lent) ; aucun e-mail réel
    settings.PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    from django.core.cache import cache

    cache.clear()
    yield
