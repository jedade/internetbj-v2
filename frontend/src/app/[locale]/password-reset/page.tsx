import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AccountCard } from '@/components/auth/account-card';
import { EmailRequestForm } from '@/components/auth/email-request-form';
import { Link } from '@/i18n/routing';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: 'passwordReset' });
  return { title: t('title'), robots: { index: false } };
}

export default async function PasswordResetPage({ params }: Props) {
  setRequestLocale((await params).locale);
  const t = await getTranslations('passwordReset');
  return (
    <AccountCard title={t('title')}>
      <p>{t('intro')}</p>
      <EmailRequestForm path="/auth/users/reset_password/" submitLabel={t('send')} sentMessage={t('sent')} />
      <p className="text-center text-sm">
        <Link href="/" className="text-primary hover:underline">
          {t('backToHome')}
        </Link>
      </p>
    </AccountCard>
  );
}
