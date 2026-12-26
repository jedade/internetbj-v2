from django.contrib.auth import get_user_model
from django.core import mail
from django.urls import reverse
from faker import Faker

from metricapi.factories import UserFactory
from metricapi.models import UserProfile
from metricapi.tests.base import BaseTestCase
import pytest
faker = Faker()


@pytest.mark.skip # fixme
class TestUser(BaseTestCase):
    def test_can_create_user(self):
        payload = {
            "username": faker.simple_profile()["username"],
            "email": faker.email(),
            "last_name": faker.last_name(),
            "first_name": faker.first_name(),
            "password": "HwwBSptyHPsas97a",
        }

        self.assertEqual(len(mail.outbox), 0)
        r = self.client.post(reverse("user-list"), data=payload)
        self.assertEqual(r.status_code, 201)
        self.assertEqual(len(UserProfile.objects.filter(user_id=r.data["id"])), 1)

        self.assertEqual(len(mail.outbox), 1)

        payload = {
            "username": faker.simple_profile()["username"],
            "email": faker.email(),
            "last_name": faker.last_name(),
            "first_name": faker.first_name(),
        }

        mail.outbox = []
        self.assertEqual(len(mail.outbox), 0)
        r = self.client.post(reverse("user-list"), data=payload)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(len(mail.outbox), 0)

        payload = {
            "password": "HwwBSptyHPsas97a",
            "email": faker.email(),
            "last_name": faker.last_name(),
            "first_name": faker.first_name(),
        }

        mail.outbox = []
        self.assertEqual(len(mail.outbox), 0)
        r = self.client.post(reverse("user-list"), data=payload)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(len(mail.outbox), 0)

    def test_can_have_unique_email_user(self):
        payload = {
            "username": faker.simple_profile()["username"],
            "email": faker.email(),
            "last_name": faker.last_name(),
            "first_name": faker.first_name(),
            "password": "HwwBSptyHPsas97a",
        }

        self.assertEqual(len(mail.outbox), 0)
        r = self.client.post(reverse("user-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["username"] = faker.simple_profile()["username"]
        r = self.client.post(reverse("user-list"), data=payload)
        self.assertEqual(r.status_code, 400)

    def test_cannot_patch_user_with_existing_email(self):
        email = faker.email()
        UserFactory(is_active=True, email=email)

        # we should not allow a user to update his account with the email of another user
        u2 = UserFactory(is_active=True)
        self.client.force_authenticate(u2)
        r = self.client.patch(
            reverse("user-detail", args=[u2.pk]), data={"email": email}
        )
        self.assertEqual(r.status_code, 400)

    def test_can_patch_user(self):
        # test can patch me
        payload = {
            "username": faker.simple_profile()["username"],
            "email": faker.email(),
            "last_name": faker.last_name(),
            "first_name": faker.first_name(),
        }

        u = UserFactory(is_active=True)

        self.client.force_authenticate(u)
        r = self.client.patch(reverse("user-detail", args=[u.pk]), data=payload)
        self.assertEqual(r.status_code, 200)

        u.refresh_from_db()
        self.assertEqual(u.username, payload["username"])
        self.assertEqual(u.email, payload["email"])
        self.assertEqual(u.last_name, payload["last_name"])
        self.assertEqual(u.first_name, payload["first_name"])

        u = UserFactory(is_active=True)

        payload["username"] = faker.simple_profile()["username"]
        payload["email"] = faker.email()

        self.client.force_authenticate(u)
        r = self.client.patch(reverse("user-me"), data=payload)
        u.refresh_from_db()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(u.username, payload["username"])
        self.assertEqual(u.email, payload["email"])
        self.assertEqual(u.last_name, payload["last_name"])
        self.assertEqual(u.first_name, payload["first_name"])

        # test only admin can patch any user
        payload = {
            "username": faker.simple_profile()["username"],
            "email": faker.email(),
            "last_name": faker.last_name(),
            "first_name": faker.first_name(),
        }

        u = UserFactory(is_active=True)
        r = self.client.patch(reverse("user-detail", args=[u.pk]), data=payload)
        self.assertEqual(r.status_code, 404)

        self.client.force_authenticate(u)
        r = self.client.patch(reverse("user-detail", args=[u.pk]), data=payload)

        self.assertEqual(r.status_code, 200)

        # patch me

    def test_can_create_user_whitout_name(self):
        payload = {
            "username": faker.simple_profile()["username"],
            "email": faker.email(),
            "password": "HwwBSptyHPsas97a",
        }

        self.assertEqual(len(mail.outbox), 0)
        r = self.client.post(reverse("user-list"), data=payload)
        self.assertEqual(r.status_code, 201)
        self.assertEqual(len(UserProfile.objects.filter(user_id=r.data["id"])), 1)

        self.assertEqual(len(mail.outbox), 1)

    def test_can_login_and_access_service(self):
        self.client.logout()

        payload = {
            "username": faker.simple_profile()["username"],
            "email": faker.email(),
            "last_name": faker.last_name(),
            "first_name": faker.first_name(),
            "password": "HwwBSptyHPsas97a",
        }

        r = self.client.post(reverse("user-list"), data=payload)

        User = get_user_model()
        user = User.objects.get(pk=r.data["id"])
        user.is_active = True
        user.save()

        payload = {"username": user.username, "password": "HwwBSptyHPsas97a"}
        r = self.client.post(reverse("jwt-create"), data=payload)

        self.assertEqual(r.status_code, 200)
        jwt_token = r.data["access"]

        r = self.client.get(
            reverse("user-me"), HTTP_AUTHORIZATION=f"Bearer {jwt_token}"
        )

        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["id"], user.id)
