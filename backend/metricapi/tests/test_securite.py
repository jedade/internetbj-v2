"""Tests de non-régression de l'audit de sécurité (décembre 2026)."""
import re

import pytest
from django.contrib import admin
from django.contrib.auth.models import Group
from django.core import mail
from django.core.cache import cache
from django.test import RequestFactory
from django.urls import reverse
from rest_framework.test import APIClient

from metricapi import mfa
from metricapi.api_v2 import _cached, slug_list, MAX_SERIES
from metricapi.safe_export import safe_cell

PWD = "Un-mot-de-passe-solide-42"


@pytest.fixture(autouse=True)
def setup(settings):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "secu"}}
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.MFA_ENABLED = True
    cache.clear()


def last_code():
    return re.search(r" : (\d{6})", mail.outbox[-1].body).group(1)


@pytest.fixture
def user(django_user_model):
    return django_user_model.objects.create_user("alice", "alice@example.org", PWD)


# --- authentification ---

@pytest.mark.django_db
@pytest.mark.parametrize("url", ["/auth/jwt/create", "/auth/jwt/create/"])
def test_login_never_skips_email_code(user, url):
    """L'ancienne route djoser « ^jwt/create/? » répondait sans barre finale avec des jetons directs."""
    r = APIClient().post(url, {"username": "alice", "password": PWD}, format="json")
    assert r.status_code == 200 and "access" not in r.json() and r.json()["mfa_required"]


@pytest.mark.django_db
def test_resend_code_replaces_previous_one(user):
    api = APIClient()
    first = api.post("/auth/jwt/create/", {"username": "alice", "password": PWD}, format="json").json()["mfa_token"]
    old_code = last_code()
    r = api.post("/auth/jwt/resend-code/", {"mfa_token": first}, format="json")
    assert r.status_code == 200 and len(mail.outbox) == 2
    new = r.json()["mfa_token"]
    assert api.post("/auth/jwt/verify-code/", {"mfa_token": first, "code": old_code}, format="json").status_code == 401
    r = api.post("/auth/jwt/verify-code/", {"mfa_token": new, "code": last_code()}, format="json")
    assert r.status_code == 200 and r.json()["access"]
    assert api.post("/auth/jwt/resend-code/", {"mfa_token": "inconnu"}, format="json").status_code == 401


@pytest.mark.django_db
def test_new_challenge_invalidates_previous_one(user):
    a = mfa.start_challenge(user, "api")
    code_a = last_code()
    mfa.start_challenge(user, "api")
    assert mfa.verify_challenge(a, code_a, "api") is None


@pytest.mark.django_db
def test_account_locks_after_many_failures(user, settings):
    settings.MFA_MAX_FAILURES_PER_HOUR = 3
    settings.MFA_MAX_ATTEMPTS = 1
    with pytest.raises(mfa.MfaLocked):
        for _ in range(10):
            c = mfa.start_challenge(user, "api")
            mfa.verify_challenge(c, "000000" if last_code() != "000000" else "111111", "api")


@pytest.mark.django_db
def test_email_cannot_be_changed_through_api(user):
    api = APIClient()
    api.force_authenticate(user)
    api.patch("/auth/users/me/", {"email": "pirate@example.org"}, format="json")
    user.refresh_from_db()
    assert user.email == "alice@example.org"


@pytest.mark.django_db
def test_health_is_private_ping_is_public(client):
    assert client.get("/api/ping/").status_code == 200
    r = client.get("/api/health/")
    # ni accès, ni redirection : l'en-tête Location révélerait l'adresse de l'administration
    assert r.status_code == 404 and "Location" not in r


# --- administration ---

@pytest.mark.django_db
def test_platform_admin_cannot_escalate(django_user_model):
    root = django_user_model.objects.create_superuser("root", "root@example.org", PWD)
    staff = django_user_model.objects.create_user("gestion", "g@example.org", PWD, is_staff=True)
    staff.groups.add(Group.objects.get(name="Administrateurs plateforme"))
    request = RequestFactory().get("/")
    request.user = django_user_model.objects.get(pk=staff.pk)
    model_admin = admin.site._registry[django_user_model]
    assert not model_admin.has_change_permission(request, root)
    assert not model_admin.has_delete_permission(request, root)
    assert {"is_superuser", "is_staff", "groups", "user_permissions"} <= set(model_admin.get_readonly_fields(request, staff))


@pytest.mark.django_db
def test_admin_login_is_rate_limited(client, django_user_model):
    django_user_model.objects.create_superuser("root", "root@example.org", PWD)
    login = reverse("admin:login")
    for _ in range(10):
        client.post(login, {"username": "root", "password": "faux"})
    r = client.post(login, {"username": "root", "password": PWD})
    assert b"mfa_code" not in r.content and not mail.outbox


# --- API publique ---

def test_formula_cells_are_neutralised():
    assert safe_cell("=HYPERLINK(\"http://x\")") == "'=HYPERLINK(\"http://x\")"
    assert safe_cell("-1") == "'-1" and safe_cell(-1) == -1 and safe_cell("Bénin") == "Bénin"


def test_cache_key_distinguishes_none_from_text():
    assert _cached(["k", None], lambda: "vide") == "vide"
    assert _cached(["k", "None"], lambda: "texte") == "texte"


def test_slug_list_is_capped():
    assert slug_list("a,a,b") == ["a", "b"]
    assert len(slug_list(",".join(f"m{i}" for i in range(100)))) == MAX_SERIES


@pytest.mark.django_db
def test_v2_rejects_unknown_frequency():
    assert APIClient().get(reverse("v2:series"), {"metrics": "x", "frequency": "n'importe"}).status_code == 400


@pytest.mark.django_db
@pytest.mark.parametrize("days", ["99999999", "-5", "abc"])
def test_map_days_whitelist(days):
    r = APIClient().get(reverse("v2:map"), {"days": days})
    assert r.status_code == 200 and r.json()["days"] == 90


@pytest.mark.django_db
def test_measurement_operator_is_a_known_value():
    r = APIClient().post(reverse("v2:measurements"), {"kind": "speed", "operator": "<script>"}, format="json")
    assert r.status_code == 400 and "operator" in r.json()


@pytest.mark.django_db
def test_v1_get_with_body_does_not_crash():
    r = APIClient().generic("GET", reverse("metric-list"), '{"metric": "abc"}', content_type="application/json")
    assert r.status_code == 200


@pytest.mark.django_db
@pytest.mark.parametrize("url", ["localhost", "redis", "10.0.0.1", "169.254.169.254", "x.com&scan=1"])
def test_url_test_refuses_internal_targets(url, user):
    api = APIClient()
    api.force_authenticate(user)
    r = api.post("/api/mesures/url-test/", {"url": url, "type": "domain_scan"}, format="json")
    assert r.status_code == 400
