'use client';

import { use } from 'react';
import { useTranslations } from 'next-intl';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { usePageTitle } from '@/components/layout/page-title';
import { InlineLoader } from '@/components/ui/brand-loader';
import { buttonClass } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/notice';
import { SupersetEmbed } from '@/components/ui/superset-embed';
import { useAnalyses } from '@/hooks/use-analyses';
import { Link } from '@/i18n/routing';

export default function AnalysisDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { analyses, loading, error, retry } = useAnalyses();
  const t = useTranslations('analyses.detail');
  const tPage = useTranslations('analyses.page');
  const analysis = analyses.find((a) => a.id === id);
  usePageTitle(analysis?.label);

  if (loading && !analysis) return <InlineLoader label={t('loadingAnalysis')} height={400} />;
  if (error) return <ErrorNotice onRetry={retry}>{tPage('loadError')}</ErrorNotice>;
  if (!analysis) {
    return (
      <div className="text-center py-16 space-y-4">
        <h2 className="text-2xl font-semibold text-text-secondary">{t('notFound')}</h2>
        <p>{t('notFoundDescription')}</p>
        <Link href="/analyses" className={buttonClass()}>
          {t('backToAnalyses')}
        </Link>
      </div>
    );
  }
  return (
    <ProtectedRoute>
      <div className="bg-card rounded-lg shadow-card overflow-hidden">
        <SupersetEmbed dashboardId={analysis.dashboardId} title={analysis.label} />
      </div>
    </ProtectedRoute>
  );
}
