"""Connexion au site avec double authentification par e-mail.

POST /auth/jwt/create/      identifiants → {"mfa_required": true, "mfa_token", "email_hint", "expires_in"}
POST /auth/jwt/verify-code/ {"mfa_token", "code"} → {"access", "refresh"}
POST /auth/jwt/resend-code/ {"mfa_token"} → nouveau défi (sans renvoyer le mot de passe)
POST /auth/jwt/logout/      {"refresh"} → jeton révoqué (liste noire)
(Si MFA_ENABLED est faux, /auth/jwt/create/ renvoie directement les jetons, comme avant.)
"""
import logging

from django.contrib.auth import get_user_model
from django.contrib.auth.models import update_last_login
from rest_framework import serializers, status
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.utils import get_md5_hash_password
from rest_framework_simplejwt.views import TokenRefreshView

from conf.throttling import IPRateThrottle
from metricapi import mfa, refresh_cookie
from metricapi.security_log import log_event


class LoginThrottle(IPRateThrottle):
    scope = "auth_login"
    rate = "10/min"


class CodeThrottle(IPRateThrottle):
    scope = "auth_code"
    rate = "10/min"


class RefreshThrottle(IPRateThrottle):
    scope = "auth_refresh"
    rate = "60/min"


class LogoutThrottle(IPRateThrottle):
    scope = "auth_logout"
    rate = "60/min"


class RefreshSerializer(TokenRefreshSerializer):
    """Refuse un jeton émis avant un changement de mot de passe (simplejwt ne le vérifie qu'à l'accès)."""

    def validate(self, attrs):
        token = self.token_class(attrs["refresh"])
        user = get_user_model().objects.filter(
            **{jwt_settings.USER_ID_FIELD: token.payload.get(jwt_settings.USER_ID_CLAIM)}
        ).first()
        if user is None:
            raise InvalidToken("Compte introuvable")
        if token.payload.get(jwt_settings.REVOKE_TOKEN_CLAIM) != get_md5_hash_password(user.password):
            raise InvalidToken("Le mot de passe a changé : reconnectez-vous.")
        return super().validate(attrs)


class RefreshView(TokenRefreshView):
    """Nouveau jeton d'accès. Le jeton de rafraîchissement vient du corps, sinon du cookie HttpOnly."""

    serializer_class = RefreshSerializer
    throttle_classes = [RefreshThrottle]

    def post(self, request, *args, **kwargs):
        token = request.data.get("refresh") or refresh_cookie.read(request)
        s = self.get_serializer(data={"refresh": token})
        try:
            s.is_valid(raise_exception=True)
        except TokenError as exc:
            raise InvalidToken(exc.args[0]) from exc
        return refresh_cookie.move_to_cookie(request, Response(s.validated_data))


class LogoutView(APIView):
    """Révoque le jeton de rafraîchissement et efface le cookie. Toujours 204 : rien à apprendre d'un jeton invalide."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [LogoutThrottle]

    def post(self, request):
        token = request.data.get("refresh") or refresh_cookie.read(request)
        if token:
            try:
                RefreshToken(token).blacklist()
            except TokenError:
                pass
        return refresh_cookie.clear(Response(status=status.HTTP_204_NO_CONTENT))


def tokens_for(user):
    refresh = RefreshToken.for_user(user)
    update_last_login(None, user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


class MfaLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [LoginThrottle]

    def get_authenticate_header(self, request):
        # sans cet en-tête, Django REST Framework remplace 401 par 403
        return 'Bearer realm="api"'

    def post(self, request):
        s = TokenObtainPairSerializer(data=request.data)
        try:
            s.is_valid(raise_exception=True)  # mot de passe faux ou compte inactif → 401
        except AuthenticationFailed:
            log_event("connexion_refusee", request)
            raise
        user = s.user
        if not mfa.enabled():
            return refresh_cookie.move_to_cookie(request, Response(s.validated_data))
        try:
            challenge = mfa.start_challenge(user, purpose="api")
        except mfa.MfaLocked as exc:
            log_event("compte_bloque", request, user=user)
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
            log_event("code_refuse", request)
            return Response({"detail": "Code incorrect ou expiré."}, status=status.HTTP_401_UNAUTHORIZED)
        log_event("connexion", request, user=user, level=logging.INFO)
        return refresh_cookie.move_to_cookie(request, Response(tokens_for(user)))
