from rest_framework.test import APITestCase

from metricapi.factories import UserFactory


class BaseTestCase(APITestCase):
    def setUp(self, password=None):
        self.user = UserFactory()
        self.user.set_password("123")
        self.user.save()
        self.client.force_authenticate(user=self.user)

        super().setUp()

    def _clear_user_permissions_cache(self, user=None):
        if not user:
            user = self.user

        if not user:
            user = self.user
        for attr in ("_perm_cache", "_user_perm_cache"):
            if hasattr(user, attr):
                delattr(user, attr)
