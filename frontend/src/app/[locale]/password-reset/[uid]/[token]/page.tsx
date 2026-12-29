import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AccountCard } from '@/components/auth/account-card';
import { NewPasswordForm } from '@/components/auth/new-password-form';

type Props = { params: Promise<{ locale: string; uid: string; token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: 'passwordReset' });
  return { title: t('newTitle'), robots: { index: false }, referrer: 'no-referrer' };
}

export default async function NewPasswordPage({ params }: Props) {
  const { locale, uid, token } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('passwordReset');
  return (
    <AccountCard title={t('newTitle')}>
      <NewPasswordForm uid={uid} token={token} />
    </AccountCard>
  );
}
