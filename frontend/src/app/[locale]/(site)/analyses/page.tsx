'use client';

import { ArrowRight, LineChart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { InlineLoader } from '@/components/ui/brand-loader';
import { ErrorNotice } from '@/components/ui/notice';
import { useAnalyses } from '@/hooks/use-analyses';
import { Link } from '@/i18n/routing';

/** Liste des tableaux de bord détaillés. */
export default function AnalysesPage() {
  const { analyses, loading, error, retry } = useAnalyses();
  const t = useTranslations('analyses.page');

  return (
    <div className="space-y-6 animate-fade-in">
      <p className="text-text-secondary">{t('subtitle')}</p>
      {loading && !analyses.length ? (
        <InlineLoader label={t('loading')} height={300} />
      ) : error ? (
        <ErrorNotice onRetry={retry}>{t('loadError')}</ErrorNotice>
      ) : analyses.length ? (
        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {analyses.map((a) => (
            <li key={a.id}>
              <Link href={`/analyses/${a.id}`} className="h-full flex flex-col gap-4 bg-card rounded-xl p-6 shadow-card hover:shadow-card-hover transition-shadow">
                <span className="flex items-start justify-between gap-3">
                  <span className="text-lg font-medium text-text-secondary">{a.label}</span>
                  <LineChart className="w-6 h-6 shrink-0 text-primary" aria-hidden />
                </span>
                <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary">
                  {t('viewAnalysis')}
                  <ArrowRight className="w-4 h-4" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-center py-12">
          <h2 className="text-xl font-semibold text-text-secondary">{t('noAnalyses')}</h2>
          <p className="mt-2">{t('comingSoon')}</p>
        </div>
      )}
    </div>
  );
}
