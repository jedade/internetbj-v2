'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('errorPage');
  const tCommon = useTranslations('common');
  useEffect(() => console.error(error), [error]);
  return (
    <div className="min-h-[60dvh] flex items-center justify-center px-4">
      <div className="max-w-md text-center space-y-6">
        <h2 className="text-2xl font-semibold text-text-secondary">{t('title')}</h2>
        <p>{t('description')}</p>
        <Button onClick={() => retry()}>{tCommon('retry')}</Button>
      </div>
    </div>
  );
}
