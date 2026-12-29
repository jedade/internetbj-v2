import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { routing } from '@/i18n/routing';

export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://internet.bj').replace(/\/+$/, '');

/** Titre, description, adresse canonique et version dans l'autre langue d'une page (textes : « meta » des messages). */
export async function pageMetadata(params: Promise<{ locale: string }>, page: string, path: string): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  const url = (l: string) => `/${l}${path === '/' ? '' : path}`;
  const title = t(`${page}.title`);
  const description = t(`${page}.description`);
  return {
    title: { absolute: page === 'home' ? title : `${title} · Internet.bj` },
    description,
    alternates: {
      canonical: url(locale),
      languages: { ...Object.fromEntries(routing.locales.map((l) => [l, url(l)])), 'x-default': url(routing.defaultLocale) },
    },
    openGraph: { type: 'website', siteName: 'Internet.bj', locale: locale === 'en' ? 'en_GB' : 'fr_BJ', url: url(locale), title, description },
  };
}
