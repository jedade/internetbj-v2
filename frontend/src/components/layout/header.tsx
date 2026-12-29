'use client';

import { Suspense, useState } from 'react';
import { Languages, Menu } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import AuthModal from '@/components/auth/auth-modal';
import { ThemeToggle } from '@/components/theme-toggle';
import { startNavigationLoader } from '@/components/ui/top-loader';
import { useAuth } from '@/contexts/auth-context';
import { usePathname, useRouter } from '@/i18n/routing';
import { isActive, NAVIGATION } from '@/lib/navigation';
import { useCurrentTitle } from './page-title';

/** Choix de la langue ; la page et ses filtres (?theme=…) sont conservés. */
function LanguageSelector() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const t = useTranslations('header.language');
  return (
    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-card shadow-sm text-text-secondary">
      <Languages className="w-4 h-4 shrink-0" aria-hidden />
      <span className="sr-only">{t('label')}</span>
      <select
        value={locale}
        onChange={(e) => {
          startNavigationLoader();
          router.replace({ pathname, query: Object.fromEntries(search) }, { locale: e.target.value });
        }}
        className="bg-card text-sm font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
      >
        <option value="fr" lang="fr">
          Français
        </option>
        <option value="en" lang="en">
          English
        </option>
      </select>
    </label>
  );
}

function Account() {
  const t = useTranslations('header');
  const { user, isInitializing } = useAuth();
  const [open, setOpen] = useState(false);
  if (user) {
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username;
    return (
      <span className="hidden sm:block max-w-40 truncate px-2 text-primary font-medium" title={name}>
        {name}
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        // le temps de retrouver la session : place réservée, sans proposer de se connecter
        style={isInitializing ? { visibility: 'hidden' } : undefined}
        className="px-3 sm:px-6 py-2 border border-primary text-primary rounded-lg hover:bg-primary/10 transition-colors font-medium text-sm sm:text-base cursor-pointer"
      >
        {t('login')}
      </button>
      <AuthModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function Header({ onMenuClick }: { onMenuClick: () => void }) {
  const t = useTranslations();
  const pathname = usePathname();
  const custom = useCurrentTitle();
  const page = NAVIGATION.find((i) => isActive(i.href, pathname));
  return (
    <header className="shrink-0 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex items-center gap-4 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label={t('navigation.open')}
          className="lg:hidden shrink-0 w-10 h-10 rounded-lg bg-card shadow-sm flex items-center justify-center cursor-pointer"
        >
          <Menu className="w-5 h-5 text-text-secondary" aria-hidden />
        </button>
        <h1 className="text-xl sm:text-3xl font-bold text-text-page-title">{custom ?? (page ? t(page.title) : 'Internet.bj')}</h1>
      </div>
      <div className="flex items-center gap-2 sm:gap-4 ml-auto">
        <ThemeToggle />
        <Suspense fallback={null}>
          <LanguageSelector />
        </Suspense>
        <Account />
      </div>
    </header>
  );
}
