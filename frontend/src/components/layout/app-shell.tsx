'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Header } from './header';
import { MobileSidebar } from './mobile-sidebar';
import { PageTitleProvider } from './page-title';
import { Sidebar } from './sidebar';

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = useTranslations('navigation');

  return (
    <PageTitleProvider>
      <div className="h-dvh bg-background flex overflow-hidden">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:top-2 focus:left-2 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-primary focus:text-white">
          {t('skip')}
        </a>
        <Sidebar className="hidden lg:flex" isCollapsed={collapsed} onToggleCollapse={() => setCollapsed((v) => !v)} />
        <MobileSidebar isOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <Header onMenuClick={() => setMobileOpen(true)} />
          <main id="contenu" tabIndex={-1} className="relative flex-1 p-4 sm:p-6 overflow-y-auto focus:outline-none">
            {children}
          </main>
        </div>
      </div>
    </PageTitleProvider>
  );
}
