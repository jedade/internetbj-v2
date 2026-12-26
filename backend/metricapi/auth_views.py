"""Connexion au site avec double authentification par e-mail.

POST /auth/jwt/create/      identifiants → {"mfa_required": true, "mfa_token", "email_hint", "expires_in"}
POST /auth/jwt/verify-code/ {"mfa_token", "code"} → {"access", "refresh"}
POST /auth/jwt/resend-code/ {"mfa_token"} → nouveau défi (sans renvoyer le mot de passe)
(Si MFA_ENABLED est faux, /auth/jwt/create/ renvoie directement les jetons, comme avant.)
"""
from django.contrib.auth.models import update_last_login
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from metricapi import mfa


class LoginThrottle(AnonRateThrottle):
    scope = "auth_login"
    rate = "10/min"


class CodeThrottle(AnonRateThrottle):
    scope = "auth_code"
    rate = "10/min"


def tokens_for(user):
    refresh = RefreshToken.for_user(user)
    update_last_login(None, user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


class MfaLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [LoginThrottle]

    def post(self, request):
        s = TokenObtainPairSerializer(data=request.data)
        s.is_valid(raise_exception=True)  # mot de passe faux ou compte inactif → 401
        user = s.user
        if not mfa.enabled():
            return Response(s.validated_data)
        try:
            challenge = mfa.start_challenge(user, purpose="api")
        except mfa.MfaLocked as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(challenge_payload(user, challenge))


def challenge_payload(user, challenge):
    return {
        "mfa_required": True,
        "mfa_token": challenge,
        "email_hint": mfa.mask_email(user.email),
        "expires_in": mfa.CODE_TTL,
    }


class ResendSerializer(serializers.Serializer):
    mfa_token = serializers.CharField(max_length=100)


class MfaResendView(APIView):
    """Nouveau code pour un défi en cours : le site n'a pas besoin de garder le mot de passe."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [CodeThrottle]

    def post(self, request):
        s = ResendSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            user, challenge = mfa.resend_challenge(s.validated_data["mfa_token"], purpose="api")
        except mfa.MfaLocked as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        if not challenge:
            return Response({"detail": "Session de connexion expirée : reconnectez-vous."}, status=status.HTTP_401_UNAUTHORIZED)
        return Response(challenge_payload(user, challenge))


class CodeSerializer(serializers.Serializer):
    mfa_token = serializers.CharField(max_length=100)
    code = serializers.RegexField(r"^\s*\d{6}\s*$", error_messages={"invalid": "Le code contient 6 chiffres."})


class MfaVerifyView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [CodeThrottle]

    def post(self, request):
        s = CodeSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = mfa.verify_challenge(s.validated_data["mfa_token"], s.validated_data["code"], purpose="api")
        if not user:
            return Response({"detail": "Code incorrect ou expiré."}, status=status.HTTP_401_UNAUTHORIZED)
        return Response(tokens_for(user))
