import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Building2, CalendarDays, MapPin, Server } from 'lucide-react';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { buttonClass } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { ResultTiles } from '@/components/ui/result-tiles';
import { Link } from '@/i18n/routing';
import { placeLabel } from '@/lib/client-info';
import { getShare } from '@/server/share-store';

type Props = { params: Promise<{ locale: string; id: string }> };

export const dynamic = 'force-dynamic';

// une seule lecture du stockage par visite (métadonnées et page)
const load = cache((id: string) => getShare(id).catch(() => 'unavailable' as const));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: 'share' });
  const share = await load(id);
  const description =
    share && typeof share === 'object'
      ? t('description', { download: share.download.toFixed(2), upload: share.upload?.toFixed(2) ?? '–', ping: Math.round(share.ping) })
      : undefined;
  // résultat personnel : hors des moteurs de recherche
  return { title: t('title'), description, robots: { index: false, follow: false }, openGraph: { title: t('title'), description, siteName: 'Internet.bj' } };
}

export default async function SharePage({ params }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const share = await load(id);
  if (!share) notFound();
  const t = await getTranslations('share');

  if (typeof share === 'string') {
    const expired = share === 'expired';
    return (
      <main className="min-h-dvh flex items-center justify-center bg-background px-4">
        <div className="max-w-md text-center space-y-6">
          <h1 className="text-2xl font-semibold text-text-secondary">{t(expired ? 'expired' : 'unavailable')}</h1>
          <p>{t(expired ? 'expiredHint' : 'unavailableHint')}</p>
          <Link href="/mesures" className={buttonClass()}>
            {t('runTest')}
          </Link>
        </div>
      </main>
    );
  }

  const format = await getFormatter();
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'long', timeZone: 'Africa/Porto-Novo' });
  const place = placeLabel(share.city, share.country, locale);
  const infos = [
    { icon: CalendarDays, text: day(share.timestamp) },
    { icon: Building2, text: share.isp },
    { icon: MapPin, text: place },
    { icon: Server, text: share.server },
  ].filter((i) => i.text);

  return (
    <main className="min-h-dvh bg-background py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold text-text-secondary">{t('title')}</h1>
          <p>{t('subtitle')}</p>
        </div>
        <div className="p-6 sm:p-8 rounded-xl bg-card shadow-card space-y-6">
          <Logo file="logo-with-powered.png" alt="Internet.bj" width={200} height={100} className="w-48 h-auto" />
          <ResultTiles {...share} />
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {infos.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2">
                <Icon className="w-4 h-4 shrink-0" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
          <p className="text-xs">{t('expiresOn', { date: day(share.expiresAt) })}</p>
        </div>
        <p className="text-center">
          <Link href="/mesures" className={buttonClass()}>
            {t('runTest')}
          </Link>
        </p>
      </div>
    </main>
  );
}
