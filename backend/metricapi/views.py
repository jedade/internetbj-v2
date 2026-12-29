# Create your views here.
from django.db.models import ProtectedError
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, OpenApiParameter
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import NotFound
from rest_framework.filters import BaseFilterBackend, OrderingFilter
from rest_framework.permissions import (
    SAFE_METHODS,
    BasePermission,
    IsAuthenticated,
)

from conf.throttling import IPRateThrottle

from metricapi.constants import VISIBILITY
from metricapi.models import Category, Metric, MetricValue, Menu
from metricapi.serializers import (
    CategorySerializer,
    MetricSerializer,
    MetricValueSerializer,
    SimpleMetricValueSerializer,
    ByLabelMetricValueSerializer,
    MenuSerializer,
)

import logging

logger = logging.getLogger(__name__)


# méthode HTTP → permission Django exigée (les mêmes que dans l'administration)
WRITE_ACTIONS = {"POST": "add", "PUT": "change", "PATCH": "change", "DELETE": "delete"}


def can_write(user, method, model):
    """Compte d'équipe ET permission de son rôle : « is_staff » seul ne donne aucun droit d'écriture."""
    action = WRITE_ACTIONS.get(method)
    return bool(
        action and user and user.is_active and user.is_staff
        and user.has_perm(f"{model._meta.app_label}.{action}_{model._meta.model_name}")
    )


class IsAdminOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or can_write(request.user, request.method, view.queryset.model)


class ProtectedDestroyMixin:
    """Suppression d'un objet encore utilisé : 409 explicite au lieu d'une erreur 500."""

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({"detail": "Suppression impossible : des données dépendent de cet élément."}, status=409)


class SupersetTokenThrottle(IPRateThrottle):
    scope = "superset_token"
    rate = "60/min"


class MenuViewSet(viewsets.ReadOnlyModelViewSet):
    """
    API endpoint for menu items
    """
    queryset = Menu.objects.filter(parent=None, is_active=True).order_by('order')
    serializer_class = MenuSerializer
    permission_classes = [IsAdminOrReadOnly]
    
    @extend_schema(
        parameters=[
            OpenApiParameter(name='dashboard_uuid', description='UUID of the Superset dashboard', required=True, type=str)
        ],
        responses={200: {'type': 'object', 'properties': {'token': {'type': 'string'}}}}
    )
    # la page « Analyses » du site exige une connexion : l'API l'exige aussi, sinon la protection n'est que visuelle
    @action(detail=False, methods=['get'], throttle_classes=[SupersetTokenThrottle], permission_classes=[IsAuthenticated])
    def get_token(self, request):
        from metricapi.utils import get_superset_guest_token, DashboardTokenException
        
        dashboard_uuid = request.query_params.get('dashboard_uuid')

        if not dashboard_uuid:
            return Response({'error': 'dashboard_uuid parameter is required'}, status=400)
        # jeton invité seulement pour un tableau de bord publié dans un menu actif
        # (sinon n'importe qui obtenait l'accès à tout tableau de bord Superset)
        if not Menu.objects.filter(widget_uuid=dashboard_uuid, is_active=True).exists():
            return Response({'error': 'Unknown dashboard'}, status=404)

        try:
            token = get_superset_guest_token(dashboard_uuid)
        except DashboardTokenException:
            logger.exception("Superset guest token failed")
            return Response({'error': 'Failed to retrieve token'}, status=502)
        
        if token:
            return Response({'token': token})
        else:
            return Response({'error': 'Failed to retrieve token'}, status=500)


class MetricValueFilterBackend(BaseFilterBackend):
    def filter_queryset(self, request, queryset, view):
        metric_key = request.query_params.get("metric", None)

        # we can filter by time
        year_key = request.query_params.get("year", None)
        month_key = request.query_params.get("month", None)
        day_key = request.query_params.get("day", None)

        if metric_key:
            metric = Metric.objects.filter(slug=metric_key).first()

            if metric:
                queryset = queryset.filter(metric=metric)

        for key, raw, low, high in (("year", year_key, 1900, 2200), ("month", month_key, 1, 12), ("day", day_key, 1, 31)):
            if not raw:
                continue
            try:
                value = int(raw)
            except ValueError:
                continue
            if not low <= value <= high:
                return queryset.none()  # date impossible : aucune valeur (et pas d'erreur 500)
            queryset = queryset.filter(**{f"frequency_value__{key}": value})

        return queryset


class NewestFilterBackend(BaseFilterBackend):
    """« newest=1 » : la dernière valeur seulement. Appliqué après le tri (on ne peut plus trier une liste tronquée)."""

    def filter_queryset(self, request, queryset, view):
        if request.query_params.get("newest") == "1" and view.action == "list":
            return queryset.order_by("-frequency_value", "-pk")[:1]
        return queryset


class MetricViewSet(ProtectedDestroyMixin, viewsets.ModelViewSet):
    serializer_class = MetricSerializer
    queryset = Metric.objects.all()
    permission_classes = [IsAdminOrReadOnly]

    def get_queryset(self):
        qs = super().get_queryset()
        if not (self.request.user and self.request.user.is_staff):
            # hors équipe : seuls les indicateurs publics et actifs sont listés (ni privés ni archivés)
            qs = qs.filter(visibility=VISIBILITY.PUBLIC, is_active=True)
        return qs


class MetricVisibilityPermission(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        is_admin = bool(request.user and request.user.is_staff)

        if request.method not in SAFE_METHODS:
            if can_write(request.user, request.method, MetricValue):
                return True
            # Écriture libre (allow_arbitrary_write) : création seulement, par un compte connecté.
            # Le corps de la requête n'est lu QUE pour une création (jamais pour une lecture : un GET
            # avec un corps JSON ouvrait sinon toutes les valeurs, privées comprises).
            if getattr(view, "action", None) == "create" and is_authenticated:
                metric_id = request.data.get("metric") if hasattr(request.data, "get") else None
                try:
                    metric = Metric.objects.get(pk=int(metric_id))
                except (Metric.DoesNotExist, TypeError, ValueError):
                    return False
                return bool(getattr(metric, "allow_arbitrary_write", False))
            return False

        if view.action in ("list",):
            metric_slug = request.query_params.get("metric", None)
            # should not be able to display all metricdata if not is_admin
            if not metric_slug:
                return is_admin

            metric = Metric.objects.filter(slug=metric_slug).first()
            if metric is None:
                # Slug inconnu : 404 explicite plutôt qu'une erreur 500
                raise NotFound(f"Metric '{metric_slug}' not found")
            if metric.visibility == VISIBILITY.PUBLIC and metric.is_active:
                return True
            # privé, partiel ou archivé : réservé à l'équipe (l'inscription est ouverte à tous)
            return is_admin

        # lecture d'une valeur précise : équipe seulement (voir has_object_permission)
        return is_admin

    def has_object_permission(self, request, view, obj):
        # l'écriture libre ne concerne que la création : jamais la modification d'une valeur existante
        if request.method in SAFE_METHODS:
            return bool(request.user and request.user.is_staff)
        return can_write(request.user, request.method, MetricValue)


class MetricValuesViewSet(viewsets.ModelViewSet):

    serializer_class = MetricValueSerializer
    queryset = MetricValue.objects.select_related("metric").order_by("frequency_value", "dimension", "pk")

    filter_backends = [DjangoFilterBackend, MetricValueFilterBackend, OrderingFilter, NewestFilterBackend]
    filterset_fields = ["frequency", "frequency_value"]
    ordering_fields = ["frequency_value"]

    permission_classes = [MetricVisibilityPermission]

    @extend_schema(
        parameters=[
            OpenApiParameter(
                name="year",
                type={
                    "type": "int",
                },
                description="filter the list by year",
                location=OpenApiParameter.QUERY,
                required=False,
                style="form",
                explode=False,
            ),
            OpenApiParameter(
                name="month",
                type={
                    "type": "int",
                },
                description="filter the list by month",
                location=OpenApiParameter.QUERY,
                required=False,
                style="form",
                explode=False,
            ),
            OpenApiParameter(
                name="day",
                type={
                    "type": "int",
                },
                description="filter the list by day",
                location=OpenApiParameter.QUERY,
                required=False,
                style="form",
                explode=False,
            ),
            OpenApiParameter(
                name="newest",
                type={
                    "type": "int",
                },
                description="if 1, we return only the latest value in the list",
                location=OpenApiParameter.QUERY,
                required=False,
                style="form",
                explode=False,
            ),
            OpenApiParameter(
                name="metric",
                type={
                    "type": "str",
                },
                description="if set, we filter the list with the values of the metric which slug is mentioned",
                location=OpenApiParameter.QUERY,
                required=False,
                style="form",
                explode=False,
            ),
            OpenApiParameter(
                name="by_label",
                type={
                    "type": "int",
                },
                description="""
                if 1, we alter the structure of the list of metricvalues by the label of it's data.
                It is currently available only for metricvalues which data property have a `label`
                """,
                location=OpenApiParameter.QUERY,
                required=False,
                style="form",
                explode=False,
            ),
        ],
    )
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def get_serializer_class(self):
        if self.action in ("list",):
            if self.request.query_params.get("by_label", None):
                return ByLabelMetricValueSerializer

            return SimpleMetricValueSerializer

        return MetricValueSerializer


class CategoryViewSet(ProtectedDestroyMixin, viewsets.ModelViewSet):
    """ " Category endpoint that allows to get category list"""

    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsAdminOrReadOnly]
