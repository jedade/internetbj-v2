"""Routes djoser (/auth/users/…) avec une limite de fréquence sur les actions sensibles.

Inscription, renvoi d'activation et réinitialisation du mot de passe envoient des e-mails :
sans limite, on pourrait créer des comptes en masse ou bombarder une adresse.
"""
from djoser.views import UserViewSet
from rest_framework.routers import DefaultRouter
from rest_framework.throttling import AnonRateThrottle

SENSITIVE = {"create", "activation", "resend_activation", "reset_password", "reset_password_confirm",
             "reset_username", "reset_username_confirm"}


class SensitiveMinuteThrottle(AnonRateThrottle):
    scope = "auth_sensitive_min"
    rate = "5/min"


class SensitiveHourThrottle(AnonRateThrottle):
    scope = "auth_sensitive_hour"
    rate = "30/hour"


class ThrottledUserViewSet(UserViewSet):
    def get_throttles(self):
        if self.action in SENSITIVE:
            return [SensitiveMinuteThrottle(), SensitiveHourThrottle()]
        return super().get_throttles()


router = DefaultRouter()
router.register("users", ThrottledUserViewSet)
urlpatterns = router.urls
