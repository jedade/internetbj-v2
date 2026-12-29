import re

from rest_framework import viewsets, serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.throttling import UserRateThrottle
import celery

from mesureapi.constants import TEST_TYPE
from mesureapi.models import UrlTest
from mesureapi.tasks import domain_scan


# nom de domaine public uniquement (ex. internet.bj) : pas d'IP, pas de nom interne (redis, db…), pas de paramètres
DOMAIN_RE = re.compile(r"^(?=.{4,253}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$")


class UrlTestSerializer(serializers.ModelSerializer):
    def validate_url(self, value):
        host = (value or "").strip().lower()
        host = re.sub(r"^https?://", "", host).split("/")[0].rstrip(".")
        if not DOMAIN_RE.match(host):
            raise serializers.ValidationError("Nom de domaine public attendu, par exemple internet.bj")
        return host

    def validate_type(self, value):
        if value == TEST_TYPE.AVAILABILITY_TEST:
            # aucun service ne réalise encore ce test : l'accepter le laissait « en attente » pour toujours
            raise serializers.ValidationError("Le test de disponibilité n'est pas encore proposé.")
        return value

    def save(self, **kwargs):
        is_create = self.instance is None

        instance = super().save()
        if is_create:
            if instance.type == TEST_TYPE.DOMAIN_SCAN:
                celery.current_app.send_task(
                    "mesureapi.tasks.domain_scan", [instance.id]
                )

        return instance

    class Meta:
        read_only_fields = [
            "results",
            "created_at",
            "state",
            "pk",
        ]
        fields = read_only_fields + ["url", "type"]
        model = UrlTest



class UrlTestThrottle(UserRateThrottle):
    scope = "url_test"
    rate = "20/hour"

class UrlTestViewset(
    viewsets.mixins.RetrieveModelMixin,
    viewsets.mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    queryset = UrlTest.objects.all()
    serializer_class = UrlTestSerializer
    # le serveur contacte l'adresse donnée : réservé aux comptes connectés, et limité
    permission_classes = [IsAuthenticated]
    throttle_classes = [UrlTestThrottle]
