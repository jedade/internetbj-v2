"""Connexion à l'administration en deux étapes : mot de passe, puis code reçu par e-mail."""
import hashlib
import logging

from django import forms
from django.contrib import admin
from django.contrib.admin.forms import AdminAuthenticationForm
from django.forms.utils import ErrorDict
from django.contrib.auth import login as auth_login
from django.core.cache import cache
from django.shortcuts import redirect, render
from django.urls import reverse
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect

from unfold.widgets import UnfoldAdminTextInputWidget

from conf.throttling import network_key
from metricapi import mfa
from metricapi.security_log import client_ip, log_event

SESSION_KEY = "admin_mfa"


class MfaCodeForm(forms.Form):
    mfa_code = forms.CharField(
        label="Code reçu par e-mail",
        max_length=6,
        widget=UnfoldAdminTextInputWidget(
            attrs={"inputmode": "numeric", "autocomplete": "one-time-code", "pattern": "[0-9]{6}", "autofocus": True}
        ),
    )


_default_login = admin.AdminSite.login

# Limites de l'étape « mot de passe » (en plus des limites par compte de mfa.py)
LOGIN_MAX_PER_IP = 10  # échecs par IP en 15 minutes
LOGIN_MAX_PER_USERNAME = 20  # échecs par identifiant et par IP en 1 heure


def _key(scope, value):
    # empreinte : ni identifiant ni adresse IP en clair dans le cache
    return f"admin:fail:{scope}:{hashlib.sha256(value.encode()).hexdigest()[:32]}"


def _failure_keys(request):
    """Compteurs de l'étape 1 : par adresse IP, et par couple (identifiant, adresse IP).

    Un compteur par identifiant seul permettrait à n'importe qui de bloquer un administrateur
    depuis l'extérieur. Les essais répartis sur beaucoup d'adresses restent arrêtés par le code
    e-mail (compteurs par compte de mfa.py).
    """
    ip = network_key(client_ip(request)) or "?"
    username = (request.POST.get("username") or "").lower()[:150]
    return (_key("ip", ip), LOGIN_MAX_PER_IP, 900), (_key("user", f"{username}|{ip}"), LOGIN_MAX_PER_USERNAME, 3600)


def _too_many(request):
    return any((cache.get(key) or 0) >= limit for key, limit, _ttl in _failure_keys(request))


def _record_failure(request):
    for key, _limit, ttl in _failure_keys(request):
        cache.add(key, 0, ttl)
        try:
            cache.incr(key)
        except ValueError:
            pass


def _login_page(request, form, extra_context=None):
    """Page de connexion d'origine (gabarit Unfold), sans jamais connecter : seule notre étape 2 connecte."""
    site = admin.site
    ctx = {
        **site.each_context(request),
        "title": "Connexion",
        "app_path": request.get_full_path(),
        "form": form,
        "username": request.user.get_username(),
        "next": request.POST.get("next") or request.GET.get("next") or "",
        **(extra_context or {}),
    }
    return render(request, site.login_template or "admin/login.html", ctx)


def _next_url(request):
    nxt = request.POST.get("next") or request.GET.get("next") or ""
    ok = url_has_allowed_host_and_scheme(nxt, allowed_hosts={request.get_host()}, require_https=request.is_secure())
    return nxt if ok and nxt else reverse("admin:index")


@never_cache
@csrf_protect
def admin_login(request, extra_context=None):
    site = admin.site
    if request.user.is_authenticated and request.user.is_active and request.user.is_staff:
        return redirect(_next_url(request))
    if not mfa.enabled():
        return _default_login(site, request, extra_context)

    ctx = {**site.each_context(request), "title": "Code de connexion", "site_header": site.site_header,
           "form": MfaCodeForm()}

    # Étape 2 : code reçu par e-mail
    if request.method == "POST" and "mfa_code" in request.POST:
        pending = request.session.get(SESSION_KEY) or {}
        if mfa.challenge_user_id(pending.get("challenge"), purpose="admin") is None:
            # aucun défi en cours pour cette session : rien à vérifier, rien à compter
            request.session.pop(SESSION_KEY, None)
            return redirect(reverse("admin:login"))
        if _too_many(request):
            log_event("admin_blocage", request)
            ctx.update(error="Trop de tentatives. Réessayez dans quelques minutes.", email_hint=pending.get("hint"))
            return render(request, "admin/mfa_code.html", ctx, status=429)
        user = mfa.verify_challenge(pending.get("challenge"), request.POST.get("mfa_code"), purpose="admin")
        if user and user.is_staff:
            request.session.pop(SESSION_KEY, None)
            log_event("admin_connexion", request, user=user, level=logging.INFO)
            auth_login(request, user, backend="django.contrib.auth.backends.ModelBackend")
            return redirect(pending.get("next") or reverse("admin:index"))
        _record_failure(request)
        log_event("admin_code_refuse", request)
        ctx.update(error="Code incorrect ou expiré. Reconnectez-vous si le problème persiste.", email_hint=pending.get("hint"))
        return render(request, "admin/mfa_code.html", ctx)

    # Étape 1 : identifiants
    if request.method == "POST":
        if _too_many(request):
            log_event("admin_blocage", request)
            # formulaire non validé (aucune vérification du mot de passe pendant le blocage)
            form = AdminAuthenticationForm(request)
            form._errors, form.cleaned_data = ErrorDict(), {}
            form.add_error(None, "Trop de tentatives de connexion. Réessayez dans quelques minutes.")
            resp = _login_page(request, form, extra_context)
            resp.status_code = 429
            return resp
        form = AdminAuthenticationForm(request, data=request.POST)
        if not form.is_valid():
            _record_failure(request)
            log_event("admin_mot_de_passe_refuse", request)
            # on affiche nous-mêmes le formulaire en erreur : la connexion Django d'origine n'est jamais appelée en POST
            return _login_page(request, form, extra_context)
        if form.is_valid():
            user = form.get_user()
            try:
                challenge = mfa.start_challenge(user, purpose="admin")
            except (ValueError, mfa.MfaLocked) as exc:
                ctx.update(error=str(exc))
                return render(request, "admin/mfa_code.html", ctx)
            hint = mfa.mask_email(user.email)
            request.session[SESSION_KEY] = {"challenge": challenge, "next": _next_url(request), "hint": hint}
            ctx.update(email_hint=hint, minutes=mfa.CODE_TTL // 60)
            return render(request, "admin/mfa_code.html", ctx)
    # GET : page de connexion (aucune connexion possible sans POST)
    return _login_page(request, AdminAuthenticationForm(request), extra_context)
