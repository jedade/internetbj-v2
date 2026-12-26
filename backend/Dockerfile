# Backend Internet.bj (Django, gunicorn, Celery) : image de production
FROM python:3.13-slim-bookworm AS builder
RUN apt-get update && apt-get install -y --no-install-recommends build-essential libpq-dev libffi-dev \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir poetry==2.5.2
# poetry installe dans l'environnement virtuel actif
RUN python -m venv --without-pip /opt/venv
ENV VIRTUAL_ENV=/opt/venv PATH=/opt/venv/bin:$PATH
WORKDIR /app
COPY pyproject.toml poetry.lock ./
RUN poetry install --only main --no-root --no-interaction --no-cache

FROM python:3.13-slim-bookworm
# chromium : lecture du coût des coupures (Playwright).
# masscan est volontairement absent : le balayage de ports de réseaux tiers ne doit pas partir de ce serveur.
RUN apt-get update && apt-get install -y --no-install-recommends libpq5 chromium ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    # pip ne sert plus ici, et il embarque ses propres bibliothèques, parfois vulnérables
    && pip uninstall -y --root-user-action=ignore pip \
    && useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin app
ENV PATH=/opt/venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    HOME=/tmp \
    GOOGLE_CHROME_BIN=/usr/bin/chromium
WORKDIR /app
COPY --from=builder /opt/venv /opt/venv
COPY conf/ conf/
COPY metricapi/ metricapi/
COPY mesureapi/ mesureapi/
COPY manage.py .
COPY conf/production_settings.py conf/local_settings.py
# lisible par l'utilisateur « app » quel que soit l'umask du serveur ; fichiers statiques servis par WhiteNoise
RUN chmod -R a+rX /app && mkdir -p /mnt/static /mnt/media \
    && python manage.py collectstatic --noinput && chmod -R a+rX /mnt/static && chown app:app /mnt/media
USER app
EXPOSE 8000
CMD ["gunicorn", "--workers=3", "--timeout=60", "--worker-tmp-dir=/dev/shm", "-b", "0.0.0.0:8000", "conf.wsgi"]
