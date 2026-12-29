import { BarChart3, FileText, History, Info, LayoutDashboard, LineChart, Map as MapIcon, Gauge, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface NavItem {
  href: string;
  /** clé de « navigation » (menu) */
  label: string;
  /** clé complète du titre affiché dans l'en-tête */
  title: string;
  /** icône du jeu de la maquette (public/icon) ; à défaut, celle de lucide */
  image?: string;
  icon: LucideIcon;
  group: 'main' | 'more';
}

/** Pages du site : une seule liste pour le menu, le menu mobile et les titres. */
export const NAVIGATION: NavItem[] = [
  { href: '/', label: 'dashboard', title: 'dashboard.title', image: 'dashboard', icon: LayoutDashboard, group: 'main' },
  { href: '/indicateurs', label: 'indicators', title: 'indicators.title', icon: BarChart3, group: 'main' },
  { href: '/carte', label: 'map', title: 'mapPage.title', icon: MapIcon, group: 'main' },
  { href: '/mesures', label: 'measures', title: 'measures.title', image: 'mesures', icon: Gauge, group: 'main' },
  { href: '/analyses', label: 'analyses', title: 'analyses.title', image: 'analyses', icon: LineChart, group: 'main' },
  { href: '/a-propos', label: 'about', title: 'about.title', image: 'a-propos', icon: Info, group: 'main' },
  { href: '/histoire', label: 'history', title: 'timeline.title', image: 'histoire', icon: History, group: 'more' },
  { href: '/documentation', label: 'documentation', title: 'docsPage.title', image: 'documentation', icon: FileText, group: 'more' },
];

/** `pathname` sans la langue. Une sous-page garde l'onglet de sa page mère actif. */
export function isActive(href: string, pathname: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

export const navItemClass = (active: boolean, collapsed: boolean) =>
  cn(
    'flex items-center px-4 py-3 rounded-lg font-medium transition-all duration-200',
    active ? 'bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white shadow-md' : 'text-text-primary dark:text-text-on-navigation hover:bg-background',
    collapsed && 'justify-center px-2',
  );
