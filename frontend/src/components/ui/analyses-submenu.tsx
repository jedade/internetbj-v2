'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAnalyses } from '@/hooks/use-analyses';
import { Link, usePathname } from '@/i18n/routing';
import { navItemClass } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { CustomIcon } from './custom-icon';

/** Entrée « Analyses » du menu, qui déplie la liste des tableaux de bord publiés. */
export function AnalysesSubmenu({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations('analyses.submenu');
  const pathname = usePathname();
  const active = pathname.startsWith('/analyses');
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? active;
  return (
    <>
      <button type="button" onClick={() => setToggled(!open)} aria-expanded={open} className={cn(navItemClass(active, false), 'w-full cursor-pointer')}>
        <CustomIcon name="analyses" active={active} className="w-6 h-6 mr-3" size={24} />
        <span className="flex-1 text-left">{t('title')}</span>
        <ChevronDown className={cn('w-4 h-4 transition-transform', !open && '-rotate-90')} aria-hidden />
      </button>
      {open && <AnalysisLinks pathname={pathname} onNavigate={onNavigate} />}
    </>
  );
}

function AnalysisLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const t = useTranslations('analyses.submenu');
  const { analyses, loading, error, retry } = useAnalyses();
  const line = 'block px-4 py-2 text-sm';
  if (loading && !analyses.length) return <p className={cn(line, 'ml-6')}>{t('loading')}</p>;
  if (error) {
    return (
      <button type="button" onClick={retry} className={cn(line, 'ml-6 text-left text-error hover:underline cursor-pointer')}>
        {t('error')}
      </button>
    );
  }
  return (
    <ul className="ml-6 mt-1 space-y-1">
      {analyses.map((a) => (
        <li key={a.id}>
          <Link
            href={`/analyses/${a.id}`}
            onClick={onNavigate}
            aria-current={pathname === `/analyses/${a.id}` ? 'page' : undefined}
            className={cn(line, 'rounded hover:bg-background dark:text-text-on-navigation aria-[current=page]:text-primary aria-[current=page]:font-medium')}
          >
            {a.label}
          </Link>
        </li>
      ))}
      <li>
        <Link href="/analyses" onClick={onNavigate} className={cn(line, 'rounded text-text-secondary hover:bg-background')}>
          {t(analyses.length ? 'all' : 'noAnalyses')}
        </Link>
      </li>
    </ul>
  );
}
