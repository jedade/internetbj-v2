'use client';

import React from 'react';
import { MainLayout } from '@/components/layout/main-layout';
import { fontClasses } from '@/lib/fonts';
import { useAnalyses, useAnalysesSubmenu } from '@/hooks/use-analyses';
import { AnalysesSubmenu } from '@/components/ui/analyses-submenu';
import { useTranslations } from 'next-intl';
import { BrandSpinner } from "@/components/ui/brand-loader";

/**
 * Page des analyses - Liste des analyses disponibles
 */
export default function AnalysesPage() {
  const { analyses, loading, error, hasAnalyses, analysesCount } = useAnalyses();
  const { isOpen, toggleSubmenu, activeAnalysisId, setActiveAnalysis } = useAnalysesSubmenu();
  const tPage = useTranslations('analyses.page');
  const tTitle = useTranslations('analyses');

  if (loading) {
    return (
      <MainLayout title={tTitle('title')}>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <BrandSpinner size="lg" className="mx-auto mb-4 block" />
            <p className={fontClasses.body.base}>{tPage('loading')}</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (error) {
    return (
      <MainLayout title={tTitle('title')}>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center">
            <div className="text-red-500 text-6xl mb-4">⚠️</div>
            <h1 className={fontClasses.heading.h2}>{tPage('loadError')}</h1>
            <p className={fontClasses.body.base}>
              {tPage('loadErrorDescription')}
            </p>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout title={tTitle('title')}>
      <div className="space-y-6">
        {/* En-tête */}
        <div className="text-center">
          <h1 className={fontClasses.heading.h1}>
            {tPage('title')}
          </h1>
          <p className={`${fontClasses.body.large} text-text-muted mt-4`}>
            {tPage('subtitle')}
          </p>
        </div>

        {/* Statistiques */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-card rounded-xl p-6 shadow-card text-center">
            <div className="text-3xl font-bold text-primary mb-2">
              {analysesCount}
            </div>
            <div className={fontClasses.body.base}>
              {tPage('available')}
            </div>
          </div>
          
          <div className="bg-card rounded-xl p-6 shadow-card text-center">
            <div className="text-3xl font-bold text-green-600 mb-2">
              {hasAnalyses ? '✅' : '❌'}
            </div>
            <div className={fontClasses.body.base}>
              {tPage('status')}
            </div>
          </div>
          
          <div className="bg-card rounded-xl p-6 shadow-card text-center">
            <div className="text-3xl font-bold text-blue-600 mb-2">
              📊
            </div>
            <div className={fontClasses.body.base}>
              {tPage('visualizations')}
            </div>
          </div>
        </div>

        {/* Liste des analyses */}
        {hasAnalyses ? (
          <div className="space-y-4">
            <h2 className={fontClasses.heading.h2}>
              {tPage('available')}
            </h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {analyses.map((analysis) => (
                <div
                  key={analysis.id}
                  className="bg-card rounded-xl p-6 shadow-card hover:shadow-lg transition-shadow cursor-pointer"
                  onClick={() => setActiveAnalysis(analysis.id)}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h3 className={fontClasses.heading.h4}>
                      {analysis.label}
                    </h3>
                    <div className="text-2xl">📈</div>
                  </div>
                  
                  <p className={`${fontClasses.body.small} text-text-muted mb-4`}>
                    {analysis.description || tPage('defaultDescription')}
                  </p>
                  
                  <div className="flex items-center justify-between">
                    <span className={`${fontClasses.body.small} text-text-secondary`}>
                      {tPage('idLabel', { id: analysis.id })}
                    </span>
                    <button
                      className={`${fontClasses.ui.button} px-4 py-2 bg-primary text-white rounded hover:bg-primary-dark transition-colors`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveAnalysis(analysis.id);
                      }}
                    >
                      {tPage('viewAnalysis')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center py-12">
            <div className="text-6xl mb-4">📊</div>
            <h2 className={fontClasses.heading.h2}>
              {tPage('noAnalyses')}
            </h2>
            <p className={`${fontClasses.body.base} text-text-muted mt-2`}>
              {tPage('comingSoon')}
            </p>
          </div>
        )}

        {/* Menu des analyses */}
        <AnalysesSubmenu />
      </div>
    </MainLayout>
  );
}
