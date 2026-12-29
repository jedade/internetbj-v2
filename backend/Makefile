SHELL := /bin/bash
.PHONY: all clean test install install_dev run docker-build docker-login docker-push requirements check_migrations

help:
	@$(MAKE) -pRrq -f $(lastword $(MAKEFILE_LIST)) : 2>/dev/null | awk -v RS= -F: '/^# File/,/^# Finished Make data base/ {if ($$1 !~ "^[#.]") {print $$1}}' | sort | egrep -v -e '^[^[:alnum:]]' -e '^$@$$'

test:
	mkdir -p coverage/html/
	poetry run coverage run -m pytest -s
	poetry run coverage combine
	poetry run coverage report
	poetry run coverage html -d coverage/html

install_poetry:
	pip install --upgrade pip
	pip install poetry

install:
	apt-get install -y masscan
	@$(MAKE) install_poetry
	poetry install --only main

install_dev:
	@$(MAKE) install_poetry
	sudo apt-get update && sudo apt-get install -y masscan libpq-dev
	poetry install
	cp -n conf/local_settings_template.py conf/local_settings.py

run:
	# For development purposes only!
	poetry run python manage.py runserver

codestyle:
	# erreurs réelles seulement (syntaxe, noms inconnus, redéfinitions) ; « make format » pour la mise en forme
	poetry run flake8 --select=E9,F63,F7,F82,F821,F811 conf metricapi mesureapi

format:
	poetry run black conf metricapi mesureapi

clean:
	@find . -name '*.pyc' -exec rm -rf {} \;
	@find . -name '__pycache__' -exec rm -rf {} \;
	@find . -name 'Thumbs.db' -exec rm -rf {} \;
	@find . -name '*~' -exec rm -rf {} \;
	rm -rf .cache
	rm -rf build
	rm -rf dist
	rm -rf *.egg-info
	rm -rf htmlcov
	rm -rf .tox/
	rm -rf docs/_build
	rm -rf test-reports/
	rm -rf coverage/

check_migrations:
	poetry run python manage.py makemigrations --check --dry-run


load_data:
	poetry run python manage.py loaddata metricapi/fixtures/*.yaml