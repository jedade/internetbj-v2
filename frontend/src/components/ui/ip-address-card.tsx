'use client';

import { useState } from 'react';
import { Check, Copy, Globe } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { BrandSpinner } from '@/components/ui/brand-loader';

/** Adresse IPv4 du visiteur ; `ip` vide si elle n'a pas pu être trouvée. */
export function IPAddressCard({ ip, loading }: { ip: string; loading: boolean }) {
  const [copied, setCopied] = useState(false);
  const t = useTranslations('dashboard.ipAddresses');
  const tCommon = useTranslations('common');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ip);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // presse-papiers refusé par le navigateur : l'adresse reste sélectionnable
    }
  };

  return (
    <div className="bg-card rounded-xl p-6 shadow-card flex flex-wrap items-center justify-between gap-4">
      <h2 className="flex items-center gap-3 text-base sm:text-lg text-text-primary">
        <Globe className="w-5 h-5 text-primary" aria-hidden />
        {t('yourIpv4')}
      </h2>
      <div className="flex items-center gap-4">
        {loading && <BrandSpinner size="xs" />}
        <span className="text-xl sm:text-2xl font-semibold text-text-secondary">{loading ? tCommon('loading') : ip || tCommon('unknown')}</span>
        {ip && (
          <button type="button" onClick={copy} aria-label={t(copied ? 'copied' : 'copyIp')} title={t('copyIp')} className="w-8 h-8 rounded-lg bg-background flex items-center justify-center cursor-pointer">
            {copied ? <Check className="w-4 h-4 text-primary" aria-hidden /> : <Copy className="w-4 h-4 text-text-secondary" aria-hidden />}
          </button>
        )}
      </div>
    </div>
  );
}
