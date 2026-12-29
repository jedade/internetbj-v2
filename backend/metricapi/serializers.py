from collections import defaultdict
from django.utils.translation import gettext as _
from django.db import models
from django.utils.text import slugify
from djoser.serializers import (
    UserCreateSerializer as DjoserUserCreateSerializer,
    UserSerializer as DjoserUserSerializer,
)
from rest_framework import serializers

from metricapi.validators import metric_value_validator, MetricValidationError
from metricapi.models import Category, Metric, MetricValue, UserProfile, Menu
from django.contrib.auth import get_user_model

User = get_user_model()


class MenuSerializer(serializers.ModelSerializer):
    children = serializers.SerializerMethodField()
    
    def get_children(self, obj):
        if obj.children.exists():
            return MenuSerializer(obj.children.filter(is_active=True).order_by('order'), many=True).data
        return []
    
    class Meta:
        model = Menu
        fields = ['id', 'title', 'url', 'widget_uuid', 'order', 'parent', 'is_active', 'children',]


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        read_only_fields = ["pk"]
        model = Category
        fields = read_only_fields + ["name", "parent"]


class MetricSerializer(serializers.ModelSerializer):
    created_by = serializers.HiddenField(
        default=serializers.CurrentUserDefault(), write_only=True
    )

    def validate(self, data):
        name = data.get("name", None)
        if not self.instance and name:
            slug = slugify(name).replace("-", "_")
            if Metric.objects.filter(slug=slug).exists():
                raise serializers.ValidationError({"name": [f"Un indicateur porte déjà le code « {slug} »."]})
            data["slug"] = slug

        return super().validate(data)

    class Meta:
        model = Metric
        write_only_fields = ["created_by"]
        read_only_fields = ["pk", "slug"]
        fields = (
            read_only_fields
            + write_only_fields
            + [
                "name",
                "comment",
                "metric_type",
                "min_frequency",
                "category",
                "structure",
                "visibility",
                "allow_arbitrary_write",
            ]
        )


class SimpleMetricValueSerializer(serializers.ModelSerializer):
    date = serializers.DateTimeField(source="frequency_value", read_only=True)

    def to_representation(self, instance):
        r = super().to_representation(instance)

        r["date"] = instance.frequency_value.isoformat()

        return r

    class Meta:
        model = MetricValue
        read_only_fields = ["pk"]
        fields = read_only_fields + ["data", "date", "frequency", "dimension", "note"]


class ByLabelListSerializer(serializers.ListSerializer):
    def to_representation(self, data):
        iterable = data.all() if isinstance(data, models.Manager) else data

        # here we need to alter the structure of the list element before continue
        values_by_label = defaultdict(dict)
        for el in iterable:
            values = el.data.get("value") if isinstance(el.data, dict) else None
            if not isinstance(values, list):
                # valeur simple (ex. 12) : la dimension sert de libellé
                values = [{"label": el.dimension, "value": values}]
            for v in values:
                if not isinstance(v, dict):
                    continue
                by_key = v.get("label", None)
                if by_key not in values_by_label:
                    values_by_label[by_key]["label"] = by_key
                    values_by_label[by_key]["data"] = {"value": []}

                values_by_label[by_key]["data"]["value"].append(
                    {
                        "date": el.frequency_value,
                        "value": v.get("value", None),
                    }
                )

        return [self.child.to_representation(item) for item in values_by_label.values()]


class ByLabelMetricValueSerializer(serializers.Serializer):
    @classmethod
    def many_init(cls, *args, **kwargs):
        kwargs["child"] = cls()
        return ByLabelListSerializer(*args, **kwargs)

    label = serializers.CharField()
    data = serializers.JSONField()


class MetricValueSerializer(SimpleMetricValueSerializer):
    metric = serializers.PrimaryKeyRelatedField(
        queryset=Metric.objects.alias(), required=True
    )

    def validate(self, attrs):

        metric = attrs.get("metric")
        data = attrs.get("data")

        # we should validate the metric value according to the metric
        # but if it's not present, it's mean that we are doing a patch
        if not metric:
            metric = self.instance.metric
        if "data" not in attrs and self.instance is not None:
            # modification partielle sans nouvelle valeur (date, note…) : rien à valider ici
            return super().validate(attrs)

        lower_metric_type = metric.metric_type.lower().replace("-", "_")
        metric_type_validator = f"check_{lower_metric_type}_data"

        if hasattr(metric_value_validator, metric_type_validator):
            try:
                getattr(metric_value_validator, metric_type_validator)(
                    **{"data": data, "metric": metric}
                )
            except MetricValidationError as exc:
                # Propagate the specific invalid field message when available
                detail = str(exc)
                if detail:
                    raise serializers.ValidationError({"data": [detail]})
                raise serializers.ValidationError(
                    f"Le format attendue pour le type de métrique {lower_metric_type} n'est pas respecté"
                )

        validated_data = super().validate(attrs)

        return validated_data

    class Meta:
        model = MetricValue
        read_only_fields = ["pk"]
        fields = read_only_fields + ["frequency", "frequency_value", "dimension", "note", "data", "metric"]


class UserCreateSerializer(DjoserUserCreateSerializer):
    # l'unicité est traitée par la vue (auth_urls.py) : une erreur ici révélerait qui a un compte
    email = serializers.EmailField(required=True)

    last_name = serializers.CharField(required=False)
    first_name = serializers.CharField(required=False)

    class Meta:
        model = DjoserUserCreateSerializer.Meta.model
        fields = DjoserUserCreateSerializer.Meta.fields + ("last_name", "first_name")


class UserSerializer(DjoserUserSerializer):
    last_name = serializers.CharField()
    first_name = serializers.CharField()

    # L'adresse e-mail reçoit les codes de connexion : elle ne se change pas par l'API
    # (un jeton volé suffirait sinon à détourner la double authentification).
    email = serializers.EmailField(read_only=True)

    class Meta:
        model = DjoserUserSerializer.Meta.model
        fields = DjoserUserSerializer.Meta.fields + ("last_name", "first_name")
        read_only_fields = ("username", "email")
