import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/ui/button';
import { Link } from '@/i18n/routing';

export default function NotFound() {
  const t = useTranslations('notFound');
  return (
    <main className="min-h-dvh flex items-center justify-center bg-background px-4">
      <div className="max-w-md text-center space-y-6">
        <p className="text-6xl font-bold text-primary">404</p>
        <h1 className="text-2xl font-semibold text-text-secondary">{t('title')}</h1>
        <p>{t('description')}</p>
        <Link href="/" className={buttonClass()}>
          {t('home')}
        </Link>
      </div>
    </main>
  );
}
