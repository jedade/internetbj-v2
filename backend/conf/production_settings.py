"""
Réglages de production, copiés en conf/local_settings.py dans l'image.
Aucun secret ici : tout vient de l'environnement (fichier .env à la racine).
"""
import os

from .local_settings_template import *  # noqa: F401,F403

DEBUG = False

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_DB", ""),
        "USER": os.environ.get("POSTGRES_USER", ""),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", ""),
        "HOST": os.environ.get("POSTGRES_HOST", "db"),
        "PORT": "5432",
        "CONN_MAX_AGE": 60,
        "CONN_HEALTH_CHECKS": True,
    }
}

# complété par la variable CORS_ORIGINS ; retire http://localhost:3000 du modèle
CORS_ORIGIN_WHITELIST = []

STATIC_ROOT = "/mnt/static"
MEDIA_ROOT = "/mnt/media"
