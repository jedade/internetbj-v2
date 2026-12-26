'use client';

import { startNavigationLoader } from "@/components/ui/top-loader";
import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ExternalLink, RefreshCw, AlertCircle } from 'lucide-react';
import { MainLayout } from '@/components/layout/main-layout';
import { fontClasses } from '@/lib/fonts';
import { useAnalyses } from '@/hooks/use-analyses';
import { SupersetEmbed } from '@/components/ui/superset-embed';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ProcessedAnalysisItem } from '@/types/analyses';
import { useTranslations } from 'next-intl';
import { BrandSpinner } from "@/components/ui/brand-loader";

export default function AnalysisDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { getAnalysisById, loading } = useAnalyses();
  const [analysis, setAnalysis] = useState<ProcessedAnalysisItem | null>(null);
  const [notFound, setNotFound] = useState(false);
  const t = useTranslations('analyses.detail');
  const tTitle = useTranslations('analyses');

  const analysisId = params.id as string;

  useEffect(() => {
    if (!loading && analysisId) {
      const foundAnalysis = getAnalysisById(analysisId);
      if (foundAnalysis) {
        setAnalysis(foundAnalysis);
        setNotFound(false);
      } else {
        setNotFound(true);
      }
    }
  }, [analysisId, getAnalysisById, loading]);

  // Page de chargement
  if (loading) {
    return (
      <MainLayout title={t('loading')}>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <BrandSpinner size="lg" className="mx-auto mb-4 block" />
            <p className={fontClasses.body.base}>{t('loadingAnalysis')}</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  // Page d'erreur 404
  if (notFound) {
    return (
      <MainLayout title={t('notFound')}>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h1 className={fontClasses.heading.h2}>
              {t('notFound')}
            </h1>
            <p className={fontClasses.body.base}>
              {t('notFoundDescription')}
            </p>
            <button
              onClick={() => { startNavigationLoader(); router.push('/analyses'); }}
              className={`${fontClasses.ui.button} mt-4 px-6 py-2 bg-primary text-white rounded hover:bg-primary-dark transition-colors`}
            >
              {t('backToAnalyses')}
            </button>
          </div>
        </div>
      </MainLayout>
    );
  }

  // Page principale de l'analyse
  return (
    <ProtectedRoute>
      <MainLayout title={analysis?.label || t('defaultTitle')}>
      <div className="space-y-6">


        {/* Contenu principal - Intégration Superset */}
        <div className="bg-white dark:bg-dark-card rounded-lg shadow-card overflow-hidden">
          {analysis && (
            <SupersetEmbed
              dashboardId={analysis.supersetDashboardId}
              title={analysis.label}
              height={800}
            />
          )}
        </div>

       
      </div>
      </MainLayout>
    </ProtectedRoute>
  );
}
