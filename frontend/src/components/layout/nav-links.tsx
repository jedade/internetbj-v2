'use client';

import { LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AnalysesSubmenu } from '@/components/ui/analyses-submenu';
import { CustomIcon } from '@/components/ui/custom-icon';
import { useAuth } from '@/contexts/auth-context';
import { Link, usePathname } from '@/i18n/routing';
import { isActive, navItemClass, NAVIGATION, type NavItem } from '@/lib/navigation';
import { cn } from '@/lib/utils';

interface NavLinksProps {
  collapsed?: boolean;
  /** appelé au clic sur un lien (ferme le menu mobile) */
  onNavigate?: () => void;
}

/** Liens du menu, communs à la barre latérale et au menu mobile. */
export function NavLinks({ collapsed = false, onNavigate }: NavLinksProps) {
  const t = useTranslations('navigation');
  const pathname = usePathname();

  const link = (item: NavItem) => {
    const active = isActive(item.href, pathname);
    const Icon = item.icon;
    const label = t(item.label);
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? label : undefined}
        title={collapsed ? label : undefined}
        className={navItemClass(active, collapsed)}
      >
        {item.image ? (
          <CustomIcon name={item.image} active={active} className={cn('w-6 h-6 shrink-0', !collapsed && 'mr-3')} size={24} />
        ) : (
          <Icon className={cn('w-6 h-6 shrink-0', !collapsed && 'mr-3')} strokeWidth={1.75} aria-hidden />
        )}
        {!collapsed && <span>{label}</span>}
      </Link>
    );
  };
  const group = (name: NavItem['group']) => NAVIGATION.filter((i) => i.group === name);

  return (
    <nav aria-label={t('label')} className="space-y-4">
      <ul className="space-y-1">
        {group('main').map((item) => (
          <li key={item.href}>
            {item.href === '/analyses' && !collapsed ? <AnalysesSubmenu onNavigate={onNavigate} /> : link(item)}
          </li>
        ))}
      </ul>
      <ul className="space-y-1">
        {group('more').map((item) => (
          <li key={item.href}>{link(item)}</li>
        ))}
      </ul>
    </nav>
  );
}

/** Déconnexion : affichée seulement aux personnes connectées. */
export function LogoutButton({ collapsed = false, onDone }: { collapsed?: boolean; onDone?: () => void }) {
  const t = useTranslations('navigation');
  const { isAuthenticated, logout } = useAuth();
  if (!isAuthenticated) return null;
  return (
    <button
      type="button"
      onClick={() => {
        logout();
        onDone?.();
      }}
      aria-label={collapsed ? t('logout') : undefined}
      title={collapsed ? t('logout') : undefined}
      className={cn(navItemClass(false, collapsed), 'w-full cursor-pointer')}
    >
      <LogOut className={cn('w-6 h-6 shrink-0', !collapsed && 'mr-3')} strokeWidth={1.75} aria-hidden />
      {!collapsed && <span>{t('logout')}</span>}
    </button>
  );
}
