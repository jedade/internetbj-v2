'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('errorPage');
  const tCommon = useTranslations('common');
  useEffect(() => console.error(error), [error]);
  return (
    <main className="min-h-[60dvh] flex items-center justify-center px-4">
      <div className="max-w-md text-center space-y-6">
        <h1 className="text-2xl font-semibold text-text-secondary">{t('title')}</h1>
        <p>{t('description')}</p>
        <Button onClick={() => retry()}>{tCommon('retry')}</Button>
      </div>
    </main>
  );
}
