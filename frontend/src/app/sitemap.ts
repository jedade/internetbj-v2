import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';
import { SITE_URL } from '@/lib/metadata';
import { NAVIGATION } from '@/lib/navigation';

export default function sitemap(): MetadataRoute.Sitemap {
  const url = (locale: string, href: string) => `${SITE_URL}/${locale}${href === '/' ? '' : href}`;
  return NAVIGATION.flatMap(({ href }) =>
    routing.locales.map((locale) => ({
      url: url(locale, href),
      alternates: { languages: Object.fromEntries(routing.locales.map((l) => [l, url(l, href)])) },
    })),
  );
}
