'use client';

import { Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { useDark } from '@/hooks/use-theme-dark';

export function ThemeToggle() {
  const { setTheme } = useTheme();
  const dark = useDark();
  const t = useTranslations('header');
  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={t(dark ? 'lightTheme' : 'darkTheme')}
      className="w-9 h-9 rounded-lg bg-card shadow-sm flex items-center justify-center text-text-secondary cursor-pointer"
    >
      <Icon className="w-4 h-4" aria-hidden />
    </button>
  );
}
