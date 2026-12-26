from djoser.email import (
    ActivationEmail as DjoserActivationEmail,
    ConfirmationEmail as DjoserConfirmationEmail,
    PasswordResetEmail as DjoserPasswordResetEmail,
)

from conf import settings


class ActivationEmail(DjoserActivationEmail):

    template_name = "emails/activation.html"

    def get_context_data(self):
        # ActivationEmail can be deleted
        context = super().get_context_data()

        user = context.get("user")
        context["first_name"] = user.first_name
        context["site_title"] = settings.SITE_TITLE
        context["site_name"] = settings.SITE_TITLE

        return context


class ConfirmationEmail(DjoserConfirmationEmail):

    template_name = "emails/confirmation.html"

    def get_context_data(self):
        context = super().get_context_data()

        user = context.get("user")
        context["first_name"] = user.first_name
        context["site_title"] = settings.SITE_TITLE
        context["site_name"] = settings.SITE_TITLE

        return context


class PasswordResetEmail(DjoserPasswordResetEmail):

    template_name = "emails/password_reset.html"

    def get_context_data(self):
        context = super().get_context_data()

        user = context.get("user")
        print(user)
        context["first_name"] = user.first_name
        context["site_title"] = settings.SITE_TITLE
        context["site_name"] = settings.SITE_TITLE

        return context
