'use client';

import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/** Message d'erreur, avec un bouton pour réessayer quand c'est utile. */
export function ErrorNotice({ children, onRetry, className }: { children?: ReactNode; onRetry?: () => void; className?: string }) {
  const t = useTranslations('common');
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20 p-4 text-sm text-red-700 dark:text-red-300',
        className,
      )}
    >
      <span>{children ?? t('loadError')}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 font-semibold hover:underline cursor-pointer">
          <RefreshCw className="w-4 h-4" aria-hidden />
          {t('retry')}
        </button>
      )}
    </div>
  );
}
