'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Logo } from '@/components/ui/logo';
import { cn } from '@/lib/utils';
import { LogoutButton, NavLinks } from './nav-links';

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  className?: string;
}

export function Sidebar({ isCollapsed, onToggleCollapse, className }: SidebarProps) {
  const t = useTranslations('navigation');
  const Chevron = isCollapsed ? ChevronRight : ChevronLeft;
  return (
    <aside className={cn('relative shrink-0 flex-col h-full bg-card transition-[width] duration-300', isCollapsed ? 'w-24' : 'w-70', className)}>
      <div className="pt-8 px-3 flex justify-center">
        {isCollapsed ? (
          <Logo file="logo.png" alt="Internet.bj" width={120} height={120} className="h-14 w-auto object-contain" />
        ) : (
          <Logo file="full-logo.png" alt="Internet.bj" width={200} height={100} className="h-25 w-auto object-contain" />
        )}
      </div>
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!isCollapsed}
        aria-label={t(isCollapsed ? 'expand' : 'collapse')}
        className="absolute top-14 -right-4 z-10 w-8 h-8 rounded-lg bg-card shadow-card flex items-center justify-center cursor-pointer"
      >
        <Chevron className="w-4 h-4 text-text-secondary" aria-hidden />
      </button>

      <div className={cn('flex-1 min-h-0 overflow-y-auto py-6', isCollapsed ? 'px-3' : 'px-4')}>
        <NavLinks collapsed={isCollapsed} />
      </div>
      <div className={isCollapsed ? 'px-3' : 'px-4'}>
        <LogoutButton collapsed={isCollapsed} />
      </div>
      <p className="p-4 text-center text-xs text-text-secondary" suppressHydrationWarning>
        {t(isCollapsed ? 'footerShort' : 'footer', { year: String(new Date().getFullYear()) })}
      </p>
    </aside>
  );
}
