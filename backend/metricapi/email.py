from django.conf import settings
from djoser.email import (
    ActivationEmail as DjoserActivationEmail,
    BaseDjoserEmail,
    ConfirmationEmail as DjoserConfirmationEmail,
    PasswordResetEmail as DjoserPasswordResetEmail,
)


class _SiteContext:
    """Nom du site et prénom du destinataire, communs à tous nos e-mails.

    L'adresse du site (domain, protocol) vient de DJOSER["EMAIL_FRONTEND_DOMAIN"/"…_PROTOCOL"].
    """

    def get_context_data(self):
        context = super().get_context_data()
        user = context.get("user")
        context["first_name"] = getattr(user, "first_name", "")
        context["site_title"] = settings.SITE_TITLE
        context["site_name"] = settings.SITE_TITLE
        return context


class ActivationEmail(_SiteContext, DjoserActivationEmail):
    template_name = "emails/activation.html"


class ConfirmationEmail(_SiteContext, DjoserConfirmationEmail):
    template_name = "emails/confirmation.html"


class PasswordResetEmail(_SiteContext, DjoserPasswordResetEmail):
    template_name = "emails/password_reset.html"


class AccountExistsEmail(_SiteContext, BaseDjoserEmail):
    template_name = "emails/account_exists.html"
