"""Double authentification par e-mail : connexion au site (JWT) et à l'administration."""
import re

import pytest
from django.conf import settings
from django.core import mail
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APIClient

from metricapi import mfa

PWD = "Un-mot-de-passe-solide-42"


@pytest.fixture(autouse=True)
def setup(settings):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "mfa"}}
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.MFA_ENABLED = True
    cache.clear()


def last_code():
    return re.search(r" : (\d{6})", mail.outbox[-1].body).group(1)


@pytest.fixture
def user(django_user_model):
    return django_user_model.objects.create_user("alice", "alice@example.org", PWD)


@pytest.mark.django_db
def test_api_login_requires_email_code(user):
    api = APIClient()
    r = api.post("/auth/jwt/create/", {"username": "alice", "password": PWD}, format="json")
    assert r.status_code == 200 and r.json()["mfa_required"] and "access" not in r.json()
    assert r.json()["email_hint"] == "a***e@e***e.org"
    assert len(mail.outbox) == 1 and mail.outbox[0].to == ["alice@example.org"]
    assert last_code() not in mail.outbox[0].subject  # pas de code dans l'objet (notifications)
    token = r.json()["mfa_token"]
    assert api.post("/auth/jwt/verify-code/", {"mfa_token": token, "code": "000000"}, format="json").status_code == 401
    r = api.post("/auth/jwt/verify-code/", {"mfa_token": token, "code": last_code()}, format="json")
    assert r.status_code == 200 and r.json()["access"] and r.json()["refresh"]
    # usage unique
    assert api.post("/auth/jwt/verify-code/", {"mfa_token": token, "code": last_code()}, format="json").status_code == 401


@pytest.mark.django_db
def test_code_dies_after_too_many_attempts(user):
    challenge = mfa.start_challenge(user, "api")
    code = last_code()
    for _ in range(mfa.MAX_ATTEMPTS):
        assert mfa.verify_challenge(challenge, "999999" if code != "999999" else "111111", "api") is None
    assert mfa.verify_challenge(challenge, code, "api") is None  # défi supprimé
    other = mfa.start_challenge(user, "api")
    assert mfa.verify_challenge(other, last_code(), "admin") is None  # usage réservé à son but


@pytest.mark.django_db
def test_wrong_password_sends_nothing(user):
    r = APIClient().post("/auth/jwt/create/", {"username": "alice", "password": "faux"}, format="json")
    assert r.status_code in (401, 403) and not mail.outbox


@pytest.mark.django_db
def test_mfa_can_be_disabled(user, settings):
    settings.MFA_ENABLED = False
    r = APIClient().post("/auth/jwt/create/", {"username": "alice", "password": PWD}, format="json")
    assert r.json()["access"] and not mail.outbox


@pytest.mark.django_db
def test_admin_login_in_two_steps(client, django_user_model):
    django_user_model.objects.create_superuser("root", "root@example.org", PWD)
    login = reverse("admin:login")
    assert login.startswith("/" + settings.ADMIN_URL)
    r = client.post(login, {"username": "root", "password": PWD, "next": reverse("admin:index")})
    assert r.status_code == 200 and b"mfa_code" in r.content
    assert client.get(reverse("admin:index")).status_code == 302  # pas encore connecté
    r = client.post(login, {"mfa_code": "000000"})
    assert b"Code incorrect" in r.content
    r = client.post(login, {"mfa_code": last_code()})
    assert r.status_code == 302
    assert client.get(reverse("admin:index")).status_code == 200


@pytest.mark.django_db
def test_admin_not_at_default_url(client):
    assert client.get("/admin/").status_code == 404


@pytest.mark.django_db
def test_url_test_requires_login():
    r = APIClient().post("/api/mesures/url-test/", {"url": "http://169.254.169.254", "type": "domain_scan"}, format="json")
    assert r.status_code in (401, 403)


@pytest.mark.django_db
def test_registration_and_reset_are_rate_limited():
    api = APIClient()
    codes = [api.post("/auth/users/reset_password/", {"email": "x@example.org"}, format="json").status_code for _ in range(7)]
    assert 429 in codes and codes[0] != 429


def test_sender_address_is_valid():
    """Python 3.13 refuse un nom d'expéditeur contenant un point sans guillemets."""
    from email.headerregistry import Address  # noqa: F401
    from email.utils import parseaddr

    assert settings.DEFAULT_FROM_EMAIL.startswith('"')
    assert "@" in parseaddr(settings.DEFAULT_FROM_EMAIL)[1] or settings.DEFAULT_FROM_EMAIL.endswith("<>")
