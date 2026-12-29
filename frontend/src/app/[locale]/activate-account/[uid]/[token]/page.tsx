import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AccountCard } from '@/components/auth/account-card';
import { AccountActivation } from '@/components/auth/account-activation';

type Props = { params: Promise<{ locale: string; uid: string; token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: 'activation' });
  return { title: t('title'), robots: { index: false }, referrer: 'no-referrer' };
}

export default async function ActivateAccountPage({ params }: Props) {
  const { locale, uid, token } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('activation');
  return (
    <AccountCard title={t('title')}>
      <AccountActivation uid={uid} token={token} />
    </AccountCard>
  );
}
