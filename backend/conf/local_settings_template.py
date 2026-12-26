import os

# Build paths inside the project like this: os.path.join(BASE_DIR, ...)
import sys

from celery import current_app

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ALLOWED_HOSTS = ["localhost"]
INTERNAL_IPS = []

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = "<Generate_a_key, Padawan>"

# Requires 512 bits of entropy
# Generated with $ pwgen -s -y 64

# SECURITY WARNING: don't run with debug turned on in production!
# DEBUG = True
DEBUG = False

EMAIL_TO = []

STATIC_ROOT = "/mnt/static"

# Useful for uploaded files (such as company logos)
MEDIA_ROOT = "/mnt/static/upload"

# Database
# https://docs.djangoproject.com/en/1.11/ref/settings/#databases

# SQLite is fine for development purposes
DATABASES = {
    "default": {
        # Easiest config: SQLite
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": os.path.join(BASE_DIR, "db.sqlite3"),
        # Prod-like config: PostgreSQL
        # "ENGINE": "django.db.backends.postgresql",
        # "NAME": os.environ.get("POSTGRES_DB", "metricapi"),
        # "USER": os.environ.get("POSTGRES_USER", "metricapi"),
        # "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "metricapi"),
        # "HOST": os.environ.get("POSTGRES_HOST"),
    }
}

if "test" in sys.argv:
    DATABASES = {
        "default": {
            # Easiest config: SQLite
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": os.path.join(BASE_DIR, "db.sqlite3"),
        }
    }
# Quite useful to debug requests
LOCAL_INSTALLED_APPS = [
    # "debug_toolbar",
    # "query_inspector"
]

LOCAL_MIDDLEWARE = [
    # "debug_toolbar.middleware.DebugToolbarMiddleware",
    # "query_inspector.middleware.QueryCountMiddleware",
]

# Display emails in console
# EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"

# Adapt to your needs
API_ALLOWED_IPS = [
    "127.0.0.1",
]

# Set to true when you want to allow anyone to access API
# preferably keep it False because you do not want anyone to access the API but might be useful to set to True while
# testing
CORS_ORIGIN_ALLOW_ALL = False

CORS_ORIGIN_WHITELIST = [
    "http://localhost:3000",
]


REDIS_DB = os.environ.get("REDIS_DB", "0")
REDIS_HOST = os.environ.get("REDIS_HOST", "redis")
REDIS_PATH = f"redis://{REDIS_HOST}:6379/{REDIS_DB}"

CACHES = {
    "default": {
        # Basic LocMem cache if you don't want to setup Redis
        # "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": REDIS_PATH,
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
        },
    }
}

if "pytest" in sys.argv[0] or "django_test_manage" in sys.argv[0]:
    CACHES = {
        "default": {
            # Basic LocMem cache if you don't want to setup Redis
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        }
    }

# Uncomment to disable background tasks processing
# CELERY_TASK_ALWAYS_EAGER = True

CELERY_BROKER_URL = REDIS_PATH
CELERY_RESULT_BACKEND = REDIS_PATH
CELERY_ACCEPT_CONTENT = ["application/json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"

ENVIRONMENT = os.environ.get("ENVIRONMENT", "dev")

# No sentry exception in dev!
if ENVIRONMENT == "dev":
    SENTRY_DSN = None
else:
    SENTRY_DSN = os.environ.get("SENTRY_DSN") or os.environ.get("SENTRY_DNS")  # SENTRY_DNS : ancien nom

# Run Celery tests synchronously during tests
# From https://github.com/celery/celery/issues/581
def send_task(name, args=(), kwargs={}, **opts):
    task = current_app.tasks[name]
    return task.apply(args, kwargs, **opts)


if "test" in sys.argv:
    current_app.send_task = send_task
