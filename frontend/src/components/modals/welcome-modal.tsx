'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Link } from '@/i18n/routing';

export default function WelcomeModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useTranslations('welcome');
  return (
    <Dialog open={isOpen} onClose={onClose} label={t('title')} className="max-w-2xl">
      <Image src="/pop_banniere.png" alt="" width={800} height={192} className="w-full h-40 sm:h-48 object-cover" />
      <div className="p-6 sm:p-8 text-center space-y-5">
        <h2 className="text-2xl sm:text-3xl font-bold text-text-secondary">{t('title')}</h2>
        <p className="text-lg">{t.rich('description', { strong: (chunks) => <strong>{chunks}</strong> })}</p>
        <p>{t('subtitle')}</p>
        <Link href="/mesures" onClick={onClose} className={buttonClass('primary', 'px-8 py-4 text-lg')}>
          {t('launchTest')}
        </Link>
      </div>
    </Dialog>
  );
}
