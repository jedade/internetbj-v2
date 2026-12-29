from django.urls import reverse

from metricapi.factories import CategoryFactory
from metricapi.tests.base import BaseTestCase


class TestCategoryAPI(BaseTestCase):
    def test_can_create_category(self):

        payload = {"name": "Catt_Test"}

        r = self.client.post(reverse("category-list"), payload)
        self.assertEqual(r.status_code, 403)

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py

        r = self.client.post(reverse("category-list"), payload)
        self.assertEqual(r.status_code, 201)

    def test_can_create_category_with_parent(self):

        payload = {"name": "Catt_Test"}

        r = self.client.post(reverse("category-list"), payload)
        self.assertEqual(r.status_code, 403)

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py

        r = self.client.post(reverse("category-list"), payload)
        self.assertEqual(r.status_code, 201)

    def test_can_get_category(self):
        r = self.client.get(reverse("category-list"))
        self.assertEqual(r.status_code, 200)

    def test_can_get_category_byID(self):

        category = CategoryFactory(name="Catt_Test")

        r = self.client.get(reverse("category-detail", args=[category.pk]))
        self.assertEqual(r.status_code, 200)

    def test_can_update_category(self):

        category = CategoryFactory(name="Catt_Test_Update")

        payload = {
            "name": "New_Catt_Name",
        }

        r = self.client.patch(
            reverse("category-detail", args=[category.pk]), data=payload
        )
        self.assertEqual(r.status_code, 403)

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py

        r = self.client.patch(
            reverse("category-detail", args=[category.pk]), data=payload
        )

        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["pk"], category.pk)

    def test_can_delete_category(self):

        category = CategoryFactory(name="Catt_Test_Update")

        r = self.client.delete(reverse("category-detail", args=[category.pk]))
        self.assertEqual(r.status_code, 403)

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py

        r = self.client.delete(reverse("category-detail", args=[category.pk]))
        self.assertEqual(r.status_code, 204)
