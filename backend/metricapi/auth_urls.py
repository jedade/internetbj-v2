"""Routes djoser (/auth/users/…) avec une limite de fréquence sur les actions sensibles.

Inscription, renvoi d'activation et réinitialisation du mot de passe envoient des e-mails :
sans limite, on pourrait créer des comptes en masse ou bombarder une adresse. Les limites
s'appliquent par IP, compte connecté ou non, et par adresse e-mail visée.
"""
import logging

from django.contrib.auth import get_user_model
from djoser.conf import settings as djoser_settings
from djoser.views import UserViewSet
from rest_framework import status
from rest_framework.response import Response
from rest_framework.routers import DefaultRouter

from conf.throttling import IPRateThrottle, TargetEmailThrottle
from metricapi.security_log import log_event

SENSITIVE = {"create", "activation", "resend_activation", "reset_password", "reset_password_confirm",
             "reset_username", "reset_username_confirm", "set_password", "set_username"}
SENDS_EMAIL = {"create", "resend_activation", "reset_password", "reset_username"}


class SensitiveMinuteThrottle(IPRateThrottle):
    scope = "auth_sensitive_min"
    rate = "5/min"


class SensitiveHourThrottle(IPRateThrottle):
    scope = "auth_sensitive_hour"
    rate = "30/hour"


class ThrottledUserViewSet(UserViewSet):
    def get_throttles(self):
        # `me` : la suppression du compte vérifie le mot de passe, elle est donc sensible aussi
        if self.action in SENSITIVE or (self.action == "me" and self.request.method == "DELETE"):
            out = [SensitiveMinuteThrottle(), SensitiveHourThrottle()]
            if self.action in SENDS_EMAIL:
                out.append(TargetEmailThrottle())
            return out
        return super().get_throttles()

    def create(self, request, *args, **kwargs):
        """Inscription : même réponse que l'adresse soit déjà connue ou non (pas d'énumération).

        Si un compte existe déjà, c'est le titulaire de l'adresse qui en est averti par e-mail.
        """
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        existing = get_user_model().objects.filter(email__iexact=email).first()
        if existing:
            log_event("inscription_adresse_connue", request, user=existing, level=logging.INFO)
            djoser_settings.EMAIL.account_exists(request, {"user": existing}).send([existing.email])
        else:
            self.perform_create(serializer)
        return Response(
            {"username": serializer.validated_data["username"], "email": email,
             "detail": "Un e-mail vient d'être envoyé à cette adresse."},
            status=status.HTTP_201_CREATED,
        )

    def reset_password(self, request, *args, **kwargs):
        log_event("reinitialisation_demandee", request, level=logging.INFO)
        return super().reset_password(request, *args, **kwargs)

    def reset_password_confirm(self, request, *args, **kwargs):
        r = super().reset_password_confirm(request, *args, **kwargs)
        log_event("mot_de_passe_reinitialise", request)
        return r

    def set_password(self, request, *args, **kwargs):
        r = super().set_password(request, *args, **kwargs)
        log_event("mot_de_passe_change", request, user=request.user)
        return r


# les actions redéfinies gardent leur routage djoser (@action)
for _name in ("reset_password", "reset_password_confirm", "set_password"):
    _parent = getattr(UserViewSet, _name)
    _child = getattr(ThrottledUserViewSet, _name)
    for _attr in ("mapping", "detail", "url_path", "url_name", "kwargs"):
        setattr(_child, _attr, getattr(_parent, _attr))

router = DefaultRouter()
router.register("users", ThrottledUserViewSet)
urlpatterns = router.urls
