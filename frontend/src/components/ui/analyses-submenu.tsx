'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, BarChart3, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { fontClasses } from '@/lib/fonts';
import { useAnalyses, useAnalysesSubmenu } from '@/hooks/use-analyses';
import { CustomIcon } from './custom-icon';
import { useTranslations } from 'next-intl';

interface AnalysesSubmenuProps {
  isCollapsed?: boolean;
}

export function AnalysesSubmenu({ isCollapsed = false }: AnalysesSubmenuProps) {
  const { analyses, loading, error, hasAnalyses } = useAnalyses();
  const { isOpen, toggleSubmenu, setActiveAnalysis } = useAnalysesSubmenu();
  const t = useTranslations('analyses.submenu');


  return (
    <div className={cn("space-y-1", !isCollapsed ? "pl-0" : "pl-5")}>
      {/* Menu principal Analyses */}
      <button
        onClick={toggleSubmenu}
        className={cn(
          "flex items-center w-full px-4 py-3 rounded-lg transition-all duration-200",
          fontClasses.navigation.primary,
          isOpen
            ? "bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white shadow-md"
            : "text-text-primary dark:text-text-on-navigation hover:bg-background",
          isCollapsed && "justify-center",
        )}
      >
        <CustomIcon 
          name="analyses" 
          active={isOpen}
          className={cn("w-6 h-6", !isCollapsed && "mr-3")}
          size={24}
        />
        {!isCollapsed && <span className="flex-1 text-left">{t('title')}</span>}
        
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <div className="transition-transform duration-200">
            {isOpen ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </div>
        )}
      </button>

      {/* Sous-menu déroulant */}
      {isOpen && (
        <div className="ml-6 space-y-1 animate-fade-in">
          {loading && (
            <div className="flex items-center px-4 py-2 text-sm text-text-secondary">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              {t('loading')}
            </div>
          )}

          {error && (
            <div className="px-4 py-2 text-sm text-red-600 bg-red-50 rounded">
              {t('error', { error })}
            </div>
          )}

          {!loading && !error && !hasAnalyses && (
            <div className="px-4 py-2 text-sm text-text-secondary">
              {t('noAnalyses')}
            </div>
          )}

          {!loading && !error && hasAnalyses && (
            <>

              {/* Liste des analyses dynamiques */}
              {analyses.map((analysis) => (
                <Link
                  key={analysis.id}
                  href={`/analyses/${analysis.id}`}
                  className={cn(
                    "flex items-center px-4 py-2 rounded text-sm transition-colors duration-200",
                    fontClasses.navigation.secondary,
                    "text-text-primary dark:text-text-on-navigation hover:bg-background/50",
                    "hover:bg-background"
                  )}
                  onClick={() => setActiveAnalysis(analysis.id)}
                  title={analysis.description}
                >
                  <div className="w-4 h-4 mr-2 flex items-center justify-center">
                    <div className="w-2 h-2 bg-primary rounded-full"></div>
                  </div>
                  <span className="truncate">{analysis.label}</span>
                </Link>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
