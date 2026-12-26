import pytz
from django.contrib.auth import get_user_model

from metricapi import constants
from metricapi.constants import FREQUENCIES
from metricapi.models import Category, Metric, MetricValue, UserProfile
import factory.fuzzy

from faker import Faker


class MetricFactory(factory.django.DjangoModelFactory):
    name = factory.Faker("catch_phrase")
    slug = factory.Faker("catch_phrase")
    metric_type = factory.fuzzy.FuzzyChoice(constants.METRIC_TYPES)
    min_frequency = factory.LazyAttribute(lambda o: FREQUENCIES.DAY)

    class Meta:
        model = Metric


class MetricValueFactory(factory.django.DjangoModelFactory):
    frequency = factory.LazyAttribute(lambda o: FREQUENCIES.YEAR)
    frequency_value = factory.Faker(
        "date_time_this_decade",
        before_now=True,
        after_now=False,
        tzinfo=pytz.timezone("Africa/Porto-Novo"),
    )

    data = factory.LazyAttribute(lambda o: {})

    class Meta:
        model = MetricValue


class UserProfileFactory(factory.django.DjangoModelFactory):
    user = factory.SubFactory("metricapi.factories.UserFactory", userprofile=None)

    class Meta:
        model = UserProfile


class UserFactory(factory.django.DjangoModelFactory):
    username = factory.Faker("user_name")
    first_name = factory.Faker("first_name")
    email = factory.Faker("email")

    class Meta:
        model = get_user_model()


class CategoryFactory(factory.django.DjangoModelFactory):
    name = factory.Faker("catch_phrase")

    class Meta:
        model = Category
