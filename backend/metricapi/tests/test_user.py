"""Comptes : inscription, activation, réinitialisation du mot de passe, connexion et déconnexion."""
import re

import pytest
from django.core import mail
from django.core.cache import cache
from rest_framework.test import APIClient

from metricapi.models import UserProfile

pytestmark = pytest.mark.django_db
PWD = "Un-mot-de-passe-solide-42"
NEW = "Un-autre-mot-de-passe-43"
SITE = {"HTTP_X_REQUESTED_WITH": "internetbj"}


@pytest.fixture(autouse=True)
def setup(settings):
    settings.MFA_ENABLED = True
    cache.clear()


@pytest.fixture
def user(django_user_model):
    return django_user_model.objects.create_user("alice", "alice@example.org", PWD)


def signup(api, **kw):
    return api.post("/auth/users/", {"username": "bob", "email": "bob@example.org", "password": PWD, **kw}, format="json")


def link(kind):
    m = re.search(rf"(https?://[^\s\"<]+)/{kind}/([^/\s\"<]+)/([^/\s\"<]+)", mail.outbox[-1].body)
    return m.groups()


def login(api, password=PWD, **headers):
    r = api.post("/auth/jwt/create/", {"username": "alice", "password": password}, format="json", **headers)
    code = re.search(r" : (\d{6})", mail.outbox[-1].body).group(1)
    return api.post("/auth/jwt/verify-code/", {"mfa_token": r.json()["mfa_token"], "code": code}, format="json", **headers)


def test_signup_link_points_to_the_site_and_activates(django_user_model, settings):
    api = APIClient()
    assert signup(api).status_code == 201
    u = django_user_model.objects.get(username="bob")
    assert not u.is_active and UserProfile.objects.filter(user=u).count() == 1
    base, uid, token = link("activate-account")
    assert base == settings.FRONTEND_URL  # le site, pas l'API
    assert api.post("/auth/users/activation/", {"uid": uid, "token": token}, format="json").status_code == 204
    u.refresh_from_db()
    assert u.is_active


def test_signup_does_not_reveal_existing_accounts(user, django_user_model):
    known = signup(APIClient(), email="ALICE@example.org")
    unknown = signup(APIClient(), username="carl", email="carl@example.org")
    assert known.status_code == unknown.status_code == 201
    assert set(known.json()) == set(unknown.json())
    assert not django_user_model.objects.filter(username="bob").exists()
    assert mail.outbox[0].to == ["alice@example.org"] and "déjà" in mail.outbox[0].subject


def test_password_reset_revokes_all_tokens(user):
    api = APIClient()
    tokens = login(api).json()
    assert APIClient().get("/auth/users/me/", HTTP_AUTHORIZATION=f"Bearer {tokens['access']}").status_code == 200
    assert api.post("/auth/users/reset_password/", {"email": user.email}, format="json").status_code == 204
    _, uid, token = link("password-reset")
    r = api.post("/auth/users/reset_password_confirm/", {"uid": uid, "token": token, "new_password": NEW}, format="json")
    assert r.status_code == 204
    # un jeton volé avant la réinitialisation ne vaut plus rien, ni pour lire ni pour être renouvelé
    assert APIClient().get("/auth/users/me/", HTTP_AUTHORIZATION=f"Bearer {tokens['access']}").status_code == 401
    assert api.post("/auth/jwt/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code == 401


def test_logout_revokes_refresh_token(user):
    api = APIClient()
    tokens = login(api).json()
    assert api.post("/auth/jwt/logout/", {"refresh": tokens["refresh"]}, format="json").status_code == 204
    assert api.post("/auth/jwt/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code == 401
    assert api.post("/auth/jwt/logout/", {"refresh": "n'importe quoi"}, format="json").status_code == 204


def test_refresh_token_stays_in_httponly_cookie(user):
    api = APIClient()
    r = login(api, **SITE)
    assert "refresh" not in r.json() and r.json()["access"]
    c = r.cookies["ibj_refresh"]
    assert c["httponly"] and c["samesite"] == "Lax" and c["path"] == "/auth/jwt/"
    # sans l'en-tête du site (cas d'un formulaire d'un site tiers), le cookie n'est pas utilisé
    assert api.post("/auth/jwt/refresh/", {}, format="json").status_code in (400, 401)
    r2 = api.post("/auth/jwt/refresh/", {}, format="json", **SITE)
    assert r2.status_code == 200 and r2.json()["access"] and "refresh" not in r2.json()
    assert r2.cookies["ibj_refresh"].value != c.value  # rotation
    assert api.post("/auth/jwt/logout/", {}, format="json", **SITE).status_code == 204
    assert api.post("/auth/jwt/refresh/", {}, format="json", **SITE).status_code in (400, 401)


def test_limits_apply_to_logged_in_accounts_too(user):
    api = APIClient()
    api.force_authenticate(user)
    codes = [api.post("/auth/users/reset_password/", {"email": f"v{i}@example.org"}, format="json").status_code for i in range(7)]
    assert 429 in codes


def test_one_address_cannot_be_flooded(user):
    codes = [
        APIClient().post("/auth/users/reset_password/", {"email": user.email}, format="json",
                         REMOTE_ADDR=f"41.0.0.{i}").status_code
        for i in range(8)
    ]
    assert codes.count(204) == 5 and codes[-1] == 429
