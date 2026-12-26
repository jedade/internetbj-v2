import asyncio
from datetime import datetime
from typing import Optional

from asgiref.sync import sync_to_async
from django.conf import settings
from django.core.cache import cache

from metricapi.constants import FREQUENCIES
from metricapi.models import Metric, MetricValue
from metricapi.scripts import logger
import locale
import re
from metricapi.scripts.utils import get_cache_key, get_frequency_cache_data

# Coût d'une coupure d'Internet (outil NetBlocks COST), lu dans un Chromium piloté par Playwright.
# (pyppeteer, abandonné, bloquait urllib3 sur une version vulnérable.)


async def _evaluate_info_for(page, target=None):
    if target:
        await page.locator("[id=react-select-4-input]").press_sequentially(target)
        await page.keyboard.press("Enter")
        await asyncio.sleep(2)

    urls = await page.evaluate(
        """
        () => {
            const country_input = document.querySelectorAll('.money')
            const values = Array.from(country_input).map(link => link.innerText)
            return(values)
        }
    """
    )

    return get_cfa_val(urls[1])


internet_services = ["Facebook", "WhatsApp", "Twitter", "Youtube", "Instagram"]


async def _cut_data(
    country: str = "Benin",
    save_date: Optional[datetime] = None,
):
    if not save_date:
        save_date = datetime.utcnow()

    # import ici : sans Playwright/Chromium, seule cette tâche échoue, pas tout le worker Celery
    from playwright.async_api import async_playwright

    async with async_playwright() as pw:
        # signaux désactivés : la tâche Celery ne tourne pas dans le fil principal
        browser = await pw.chromium.launch(
            executable_path=settings.GOOGLE_CHROME_BIN,
            args=["--no-sandbox"],
            handle_sigint=False,
            handle_sigterm=False,
            handle_sighup=False,
        )
        try:
            await _scrape(browser, country, save_date)
        finally:
            await browser.close()


async def _scrape(browser, country, save_date):
    page = await browser.new_page()
    await page.goto("https://netblocks.org/cost/")

    await page.locator("[id=react-select-2-input]").press_sequentially(country)
    await page.keyboard.press("Enter")
    await asyncio.sleep(2)

    # save internet cut cost
    metric = await sync_to_async(
        Metric.objects.filter(slug="internet_cut_cost").first
    )()

    if not metric:
        logger.error("Unable to find metric for the slug internet_cut_cost")
    else:
        key_info = get_frequency_cache_data(FREQUENCIES.MONTH)
        cache_key = get_cache_key(metric.slug, "internet", FREQUENCIES.MONTH, key_info)

        if not cache.get(cache_key):

            internet_cut_cost = await _evaluate_info_for(page)
            await sync_to_async(MetricValue.objects.create)(
                metric=metric,
                frequency=FREQUENCIES.MONTH,
                frequency_value=save_date,
                data={"value": internet_cut_cost},
            )
            cache.set(cache_key, True, key_info.timeout)
            logger.info("Internet cut cost saved")

        else:

            logger.error("Internet cut cost already saved")

    metric = await sync_to_async(
        Metric.objects.filter(slug="social_network_cut_cost").first
    )()
    if not metric:
        logger.error("Unable to find metric for the slug social_network_cut_cost")
        return

    key_info = get_frequency_cache_data(FREQUENCIES.MONTH)
    cache_key = get_cache_key(metric.slug, "internet", FREQUENCIES.MONTH, key_info)

    if cache.get(cache_key):
        logger.error("Social Network cut cost already saved")
        return

    internet_services_cut_cost = {}
    for service in internet_services:
        cut_cost = await _evaluate_info_for(page, service)
        internet_services_cut_cost[service] = cut_cost

    await sync_to_async(MetricValue.objects.create)(
        metric=metric,
        frequency=FREQUENCIES.MONTH,
        frequency_value=save_date,
        data={"value": internet_services_cut_cost},
    )
    cache.set(cache_key, True, key_info.timeout)
    logger.info("Social network cut cost saved")


def get_cfa_val(val):
    money_pattern = r"[0-9,\.]+$"
    search_result = re.search(money_pattern, val)
    if not search_result:
        logger.error(f"Unable to extract the CFA value from {val}")
        return None

    locale.setlocale(locale.LC_ALL, "en_US.UTF8")
    val = search_result.group(0)

    return locale.atoi(val)


async def main(*args, **kwargs):
    try:
        await _cut_data()
    except Exception as e:
        logger.exception(e)
