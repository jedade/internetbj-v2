/**
 * Couleurs des séries (ordre fixe, jamais recyclé). Validées avec le validateur de palette
 * (lisibilité daltonisme, écart entre couleurs voisines) : bleu de la marque en premier.
 * Clair : contraste < 3:1 pour orange / aqua / jaune / rose → légende + vue tableau obligatoires.
 */
export const SERIES_LIGHT = ['#1b76ff', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const SERIES_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
export const MAX_SERIES = SERIES_LIGHT.length;

/** Couleurs d'état réservées à la santé (toujours accompagnées d'une icône et d'un libellé). */
export const STATUS = {
  good: { color: '#0aac23', bg: 'bg-[#0aac23]/12', text: 'text-[#067a19] dark:text-[#3fd25a]' },
  fair: { color: '#fbb315', bg: 'bg-[#fbb315]/18', text: 'text-[#8a5d00] dark:text-[#fbc94a]' },
  poor: { color: '#dc3c3d', bg: 'bg-[#dc3c3d]/12', text: 'text-[#b32627] dark:text-[#f07576]' },
} as const;

export const GRID = { light: '#e6e6e6', dark: '#2e333b' };
export const AXIS = '#718ebf'; // couleur des axes du design existant

export function seriesColors(dark: boolean): string[] {
  return dark ? SERIES_DARK : SERIES_LIGHT;
}
