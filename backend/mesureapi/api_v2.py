"""API v2 des mesures citoyennes : envoi d'une mesure, communes, carte agrégée par commune.

Vie privée : l'adresse IP n'est jamais stockée (empreinte salée seulement), les coordonnées
sont arrondies à ~1 km et la carte ne publie que des agrégats (médiane affichée à partir de
MIN_MEASURES_FOR_STATS mesures dans la commune).
"""
import hashlib
import hmac
from collections import defaultdict
from datetime import timedelta
from statistics import median

from django.conf import settings
from django.core.cache import cache
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle
from rest_framework.views import APIView

from mesureapi import geo
from mesureapi.constants import ACCESS_TYPES, LOCATION_SOURCES, MEASURE_KINDS, MIN_MEASURES_FOR_STATS
from mesureapi.models import Commune, Measurement

# Pour les mesures autres que le débit : part des mesures où ce résultat (booléen) est vrai
KIND_FLAG = {
    MEASURE_KINDS.IPV6: "ipv6",  # la connexion a une adresse IPv6
    MEASURE_KINDS.RPKI: "rov",  # l'opérateur rejette les routes RPKI invalides
    MEASURE_KINDS.DNS: "dnssec",  # le résolveur valide DNSSEC
    MEASURE_KINDS.WEB: "https",
    MEASURE_KINDS.ACCESS: "reachable",
}
MAP_CACHE_TTL = 120


class MeasurementAnonThrottle(AnonRateThrottle):
    scope = "measurements_anon"
    rate = "60/hour"


class MeasurementUserThrottle(UserRateThrottle):
    scope = "measurements_user"
    rate = "240/hour"


class MapThrottle(AnonRateThrottle):
    scope = "measures_public"
    rate = "120/min"


class _Public(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [MapThrottle]


# Opérateurs reconnus par le site (src/lib/operators.ts) : liste fermée, pas de texte libre sur la carte
OPERATOR_CHOICES = ["", "mtn", "moov", "celtiis", "isocel", "starlink", "gva", "oti", "jeny", "euphorbia",
                    "sudtel", "firstnet", "adsolutions", "sipi", "wura", "dataneo", "abc"]
MAP_DAYS = {7, 30, 90, 365, 0}


def client_ip(request):
    # Traefik (seul proxy) ajoute l'IP réelle EN DERNIER : les valeurs placées avant par le client sont ignorées
    fwd = request.META.get("HTTP_X_FORWARDED_FOR", "")
    return (fwd.split(",")[-1].strip() if fwd else request.META.get("REMOTE_ADDR", "")) or ""


def ip_fingerprint(ip):
    """Empreinte HMAC de l'IP, avec un sel qui change chaque mois : sert à repérer les abus récents
    sans permettre de suivre une adresse dans le temps (ni de la retrouver par force brute sans la clé)."""
    if not ip:
        return ""
    month = timezone.now().strftime("%Y-%m")
    return hmac.new(f"{settings.SECRET_KEY}:mesures:{month}".encode(), ip.encode(), hashlib.sha256).hexdigest()


# ------------------------------------------------------------------ communes
class CommunesView(_Public):
    """Les 77 communes en GeoJSON (code, nom, département, centroïde), pour dessiner la carte."""

    def get(self, request):
        data = cache.get("mesures:v2:communes")
        if data is None:
            data = {
                "type": "FeatureCollection",
                "source": geo.load_geojson().get("source", ""),
                "features": [
                    {
                        "type": "Feature",
                        "properties": {
                            "code": c.code,
                            "name": c.name,
                            "department": c.department,
                            "centroid": [c.centroid_lon, c.centroid_lat],
                        },
                        "geometry": {"type": "Polygon", "coordinates": c.geometry},
                    }
                    for c in Commune.objects.all()
                ],
            }
            cache.set("mesures:v2:communes", data, 24 * 3600)
        return Response(data)


def commune_json(c):
    return {"code": c.code, "name": c.name, "department": c.department} if c else None


class LocateView(_Public):
    @extend_schema(parameters=[OpenApiParameter("lat", float), OpenApiParameter("lon", float)])
    def get(self, request):
        try:
            lat, lon = float(request.query_params["lat"]), float(request.query_params["lon"])
        except (KeyError, ValueError):
            return Response({"detail": "lat et lon requis"}, status=400)
        c = geo.locate(lat, lon)
        # le rectangle englobant du Bénin couvre aussi Lomé ou Lagos : on se fie à la commune trouvée
        return Response({"commune": commune_json(c), "in_benin": c is not None})


# ------------------------------------------------------------------ envoi d'une mesure
class MeasurementInSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=MEASURE_KINDS, default=MEASURE_KINDS.SPEED)
    measured_at = serializers.DateTimeField(required=False)
    location_source = serializers.ChoiceField(choices=LOCATION_SOURCES, default=LOCATION_SOURCES.NONE)
    lat = serializers.FloatField(required=False, allow_null=True, min_value=-90, max_value=90)
    lon = serializers.FloatField(required=False, allow_null=True, min_value=-180, max_value=180)
    accuracy_m = serializers.IntegerField(required=False, allow_null=True, min_value=0, max_value=1_000_000)
    commune = serializers.SlugField(required=False, allow_blank=True)
    city = serializers.CharField(required=False, allow_blank=True, max_length=120)
    isp = serializers.CharField(required=False, allow_blank=True, max_length=160)
    asn = serializers.CharField(required=False, allow_blank=True, max_length=20)
    operator = serializers.ChoiceField(choices=OPERATOR_CHOICES, required=False, allow_blank=True)
    access_type = serializers.ChoiceField(choices=ACCESS_TYPES, default=ACCESS_TYPES.UNKNOWN)
    download_mbps = serializers.FloatField(required=False, allow_null=True, min_value=0, max_value=20000)
    upload_mbps = serializers.FloatField(required=False, allow_null=True, min_value=0, max_value=20000)
    ping_ms = serializers.FloatField(required=False, allow_null=True, min_value=0, max_value=60000)
    jitter_ms = serializers.FloatField(required=False, allow_null=True, min_value=0, max_value=60000)
    results = serializers.JSONField(required=False)
    server = serializers.CharField(required=False, allow_blank=True, max_length=160)
    client_id = serializers.CharField(required=False, allow_blank=True, max_length=64)

    def validate(self, data):
        if data["kind"] == MEASURE_KINDS.SPEED and data.get("download_mbps") is None:
            raise serializers.ValidationError({"download_mbps": "obligatoire pour une mesure de débit"})
        if data["location_source"] == LOCATION_SOURCES.MANUAL and not data.get("commune"):
            raise serializers.ValidationError({"commune": "obligatoire quand la commune est choisie"})
        if data["location_source"] == LOCATION_SOURCES.GPS and (data.get("lat") is None or data.get("lon") is None):
            raise serializers.ValidationError({"lat": "coordonnées requises pour une position GPS"})
        # date fournie par le navigateur : acceptée seulement si plausible (tests différés de 7 jours au plus)
        at = data.get("measured_at")
        now = timezone.now()
        if at is not None and not (now - timedelta(days=7) <= at <= now + timedelta(minutes=5)):
            data["measured_at"] = now
        results = data.get("results") or {}
        if not isinstance(results, dict) or len(str(results)) > 5000:
            raise serializers.ValidationError({"results": "objet JSON de moins de 5 000 caractères"})
        return data


def resolve_location(data):
    """(commune, lat, lon, source) selon la source annoncée, coordonnées arrondies."""
    source = data["location_source"]
    lat, lon = data.get("lat"), data.get("lon")
    if source == LOCATION_SOURCES.MANUAL:
        c = Commune.objects.filter(code=data["commune"]).first()
        if not c:
            raise serializers.ValidationError({"commune": "commune inconnue"})
        return c, None, None, source
    if source == LOCATION_SOURCES.GPS:
        c = geo.locate(lat, lon)
        if not geo.in_benin(lat, lon):
            return None, None, None, source  # hors du Bénin : la mesure ne va pas sur la carte
        return c, geo.round_coord(lat), geo.round_coord(lon), source
    if source == LOCATION_SOURCES.IP:
        c = geo.commune_from_city(data.get("city", "")) or (geo.locate(lat, lon) if lat is not None else None)
        return c, geo.round_coord(lat), geo.round_coord(lon), source
    return None, None, None, LOCATION_SOURCES.NONE


class MeasurementCreateView(APIView):
    """Enregistre une mesure (anonyme ou connecté). Retourne la commune retenue."""

    permission_classes = [AllowAny]
    throttle_classes = [MeasurementAnonThrottle, MeasurementUserThrottle]

    @extend_schema(request=MeasurementInSerializer)
    def post(self, request):
        s = MeasurementInSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        commune, lat, lon, source = resolve_location(d)
        m = Measurement.objects.create(
            kind=d["kind"],
            measured_at=d.get("measured_at") or timezone.now(),
            commune=commune,
            lat=lat,
            lon=lon,
            location_source=source,
            accuracy_m=d.get("accuracy_m") if source == LOCATION_SOURCES.GPS else None,
            isp=d.get("isp", ""),
            asn=d.get("asn", ""),
            operator=d.get("operator", ""),
            access_type=d["access_type"],
            download_mbps=d.get("download_mbps"),
            upload_mbps=d.get("upload_mbps"),
            ping_ms=d.get("ping_ms"),
            jitter_ms=d.get("jitter_ms"),
            results=d.get("results") or {},
            server=d.get("server", ""),
            client_id=d.get("client_id", ""),
            ip_hash=ip_fingerprint(client_ip(request)),
            user=request.user if request.user.is_authenticated else None,
        )
        return Response(
            {"id": str(m.id), "commune": commune_json(commune), "location_source": source},
            status=status.HTTP_201_CREATED,
        )


# ------------------------------------------------------------------ carte
def _med(values):
    values = [v for v in values if v is not None]
    return round(median(values), 2) if values else None


def _summary(rows, kind):
    n = len(rows)
    out = {"count": n}
    if n < MIN_MEASURES_FOR_STATS:
        # sous le seuil, aucune information qui permettrait de dater une mesure individuelle
        return out
    out["last_at"] = max(r["measured_at"] for r in rows).date().isoformat()
    if kind == MEASURE_KINDS.SPEED:
        out.update(
            download_median=_med([r["download_mbps"] for r in rows]),
            upload_median=_med([r["upload_mbps"] for r in rows]),
            ping_median=_med([r["ping_ms"] for r in rows]),
        )
    else:
        flag = KIND_FLAG.get(kind)
        known = [r["results"].get(flag) for r in rows if isinstance(r["results"], dict) and flag in r["results"]]
        out["share_true"] = round(100 * sum(1 for v in known if v) / len(known), 1) if known else None
    return out


class MapView(_Public):
    """Agrégats par commune : nombre de mesures, médianes (débit) ou part de « oui » (autres types)."""

    @extend_schema(
        parameters=[
            OpenApiParameter("kind", str, description="speed (défaut), dns, ipv6, rpki, web, access"),
            OpenApiParameter("days", int, description="période glissante en jours (défaut 90, 0 = tout)"),
            OpenApiParameter("operator", str, description="opérateur reconnu (mtn, moov, celtiis…)"),
            OpenApiParameter("access", str, description="mobile, fixe ou unknown"),
        ]
    )
    def get(self, request):
        kind = request.query_params.get("kind") or MEASURE_KINDS.SPEED
        if kind not in MEASURE_KINDS.values:
            return Response({"detail": "type de mesure inconnu"}, status=400)
        try:
            days = int(request.query_params.get("days", 90))
        except ValueError:
            days = 90
        if days not in MAP_DAYS:  # évite les débordements de date (erreur 500) et les variantes de cache sans fin
            days = 90
        operator = request.query_params.get("operator", "")
        access = request.query_params.get("access", "")
        if operator not in OPERATOR_CHOICES:
            operator = ""
        if access not in ACCESS_TYPES.values:
            access = ""
        key = f"mesures:v2:map:{kind}:{days}:{operator}:{access}"
        data = cache.get(key)
        if data is None:
            data = self.build(kind, days, operator, access)
            cache.set(key, data, MAP_CACHE_TTL)
        return Response(data)

    @staticmethod
    def build(kind, days, operator, access):
        qs = Measurement.objects.filter(kind=kind, is_valid=True)
        if days > 0:
            qs = qs.filter(measured_at__gte=timezone.now() - timedelta(days=days))
        if operator:
            qs = qs.filter(operator=operator)
        if access:
            qs = qs.filter(access_type=access)
        rows = list(
            qs.values(
                "commune__code", "measured_at", "download_mbps", "upload_mbps", "ping_ms", "results",
                "operator", "location_source",
            )
        )
        by_commune, by_op = defaultdict(list), defaultdict(lambda: defaultdict(list))
        for r in rows:
            if r["commune__code"]:
                by_commune[r["commune__code"]].append(r)
                by_op[r["commune__code"]][r["operator"] or "autre"].append(r)
        communes = {}
        for code, rs in by_commune.items():
            item = _summary(rs, kind)
            item["operators"] = {op: _summary(ors, kind) for op, ors in by_op[code].items()}
            communes[code] = item
        located = [r for r in rows if r["commune__code"]]
        sources = defaultdict(int)
        for r in located:
            sources[r["location_source"]] += 1
        return {
            "kind": kind,
            "days": days,
            "min_measures": MIN_MEASURES_FOR_STATS,
            # national : mesures placées sur une commune ou non localisées, jamais celles faites hors du Bénin
            "national": _summary([r for r in rows if r["commune__code"] or r["location_source"] != "gps"], kind),
            "located": len(located),
            "location_sources": dict(sources),
            "communes": communes,
            "generated_at": timezone.now().isoformat(),
        }
