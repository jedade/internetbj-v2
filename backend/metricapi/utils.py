import logging
import time

import httpx
from django.conf import settings
from django.core.cache import cache

logger = logging.getLogger(__name__)

# Un jeton invité Superset dure 5 min par défaut : gardé 1 min, il évite trois appels à Superset par visiteur
GUEST_TOKEN_CACHE = 60
GUEST_USERNAME = "visiteur-internetbj"  # nom neutre : le jeton est lisible par le visiteur


class DashboardTokenException(Exception):
    pass


def get_superset_guest_token(dashboard_uuid: str):
    key = f"superset:guest:{dashboard_uuid}"
    token = cache.get(key)
    if not token:
        token = _request_guest_token(dashboard_uuid)
        if token:
            cache.set(key, token, GUEST_TOKEN_CACHE)
    return token


def _request_guest_token(dashboard_uuid: str):
    """
    Get a guest token from Apache Superset for embedding dashboards

    Args:
        dashboard_uuid: UUID of the dashboard to embed

    Returns:
        str: Guest token or None if failed
    """
    username = settings.SUPERSET_USERNAME
    base_url = settings.SUPERSET_DOMAIN.rstrip("/")
    step = "start"

    logger.info(
        "superset_guest_token.start dashboard_uuid=%s base_url=%s",
        dashboard_uuid,
        base_url,
    )

    try:
        with httpx.Client(timeout=5.0) as client:
            # Step 1: Get access token
            login_url = f"{base_url}/api/v1/security/login"
            login_data = {
                "password": settings.SUPERSET_PASSWORD,
                "provider": "db",
                "refresh": False,
                "username": username
            }
            step = "login"
            t0 = time.perf_counter()
            login_response = client.post(login_url, json=login_data)
            login_response.raise_for_status()
            t1 = time.perf_counter()
            access_token = login_response.json().get("access_token")

            if not access_token:
                logger.warning(
                    "superset_guest_token.login_no_token status=%s duration_ms=%d",
                    login_response.status_code,
                    int((t1 - t0) * 1000),
                )
                raise ValueError("No access token received from Superset login")

            logger.debug(
                "superset_guest_token.login_ok status=%s duration_ms=%d",
                login_response.status_code,
                int((t1 - t0) * 1000),
            )

            # Step 2: Get CSRF token (optional if Superset uses JWT Bearer auth)
            csrf_url = f"{base_url}/api/v1/security/csrf_token/"
            headers = {
                "Authorization": f"Bearer {access_token}",
                "Referer": base_url,
            }
            step = "csrf"
            t2 = time.perf_counter()
            csrf_response = client.get(csrf_url, headers=headers)
            csrf_response.raise_for_status()
            t3 = time.perf_counter()
            csrf_token = csrf_response.json().get("result")

            logger.debug(
                "superset_guest_token.csrf_ok status=%s duration_ms=%d token_len=%s",
                csrf_response.status_code,
                int((t3 - t2) * 1000),
                len(csrf_token) if isinstance(csrf_token, str) else "n/a",
            )

            # Step 3: Get guest token
            guest_token_url = f"{base_url}/api/v1/security/guest_token/"
            guest_headers = {
                "Authorization": f"Bearer {access_token}",
                "X-CSRF-Token": csrf_token,
                "Content-Type": "application/json",
                "Referer": base_url,
            }
            guest_data = {
                "resources": [
                    {"id": dashboard_uuid, "type": "dashboard"}
                ],
                "user": {"username": GUEST_USERNAME},
                "rls": [
                    # {"clause": "team_id IN (1)"}
                ]
            }
            logger.info(
                "superset_guest_token.guest_request url=%s payload=%s",
                guest_token_url,
                guest_data,
            )
            step = "guest_token"
            t4 = time.perf_counter()
            guest_response = client.post(guest_token_url, headers=guest_headers, json=guest_data)
            guest_response.raise_for_status()
            t5 = time.perf_counter()
            token = guest_response.json().get("token")

            logger.info(
                "superset_guest_token.success dashboard_uuid=%s status=%s duration_ms=%d token_len=%s",
                dashboard_uuid,
                guest_response.status_code,
                int((t5 - t4) * 1000),
                len(token) if isinstance(token, str) else "n/a",
            )

            return token

    except httpx.HTTPStatusError as e:
        logger.error(
            "superset_guest_token.http_error step=%s status=%s url=%s body=%s",
            step,
            getattr(e.response, "status_code", "n/a"),
            getattr(e.request, "url", "n/a"),
            getattr(e.response, "text", ""),
        )

        raise DashboardTokenException(
            f"Failed to get guest token for dashboard {dashboard_uuid}"
        )
    except Exception as e:
        logger.error(
            "superset_guest_token.error step=%s error=%s",
            step,
            str(e),
        )

        raise DashboardTokenException(
            f"Failed to get guest token for dashboard {dashboard_uuid}"
        )

    return None
