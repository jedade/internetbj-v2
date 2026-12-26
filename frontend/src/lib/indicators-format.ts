/** Formatage des valeurs et périodes des indicateurs, selon la langue. */

const PERCENT_UNITS = ['%', '% population'];

function nf(locale: string, opts: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'fr-FR', opts);
}

/** Nombre et unité séparés, pour afficher l'unité en plus petit (cartes chiffres clés). */
export function formatParts(
  value: number | null | undefined,
  unit = '',
  locale = 'fr',
  compact = true,
): { num: string; unit: string } {
  if (value === null || value === undefined || Number.isNaN(value)) return { num: '—', unit: '' };
  let v = value;
  let u = unit.trim();
  if (u === 'Mbit/s' && Math.abs(v) >= 1000) {
    v = v / 1000;
    u = 'Gbit/s';
  }
  if (u === 'score /100') u = '/ 100';
  const abs = Math.abs(v);
  if (PERCENT_UNITS.includes(u)) {
    return { num: nf(locale, { maximumFractionDigits: abs < 10 ? 2 : 1 }).format(v), unit: '%' };
  }
  const num =
    compact && abs >= 1_000_000
      ? nf(locale, { notation: 'compact', maximumFractionDigits: 2 }).format(v)
      : nf(locale, { maximumFractionDigits: abs < 1 ? 3 : abs < 100 ? 2 : 0 }).format(v);
  return { num, unit: shortenUnit(u) };
}

/** Valeur courte : 11,6 M · 145 717 · 5,38 % · 213,5 M Go · 350 Gbit/s */
export function formatValue(value: number | null | undefined, unit = '', locale = 'fr', compact = true): string {
  const p = formatParts(value, unit, locale, compact);
  return p.unit ? `${p.num} ${p.unit}` : p.num;
}

/** Valeur complète (tableaux, infobulles). */
export function formatFull(value: number | null | undefined, unit = '', locale = 'fr'): string {
  return formatValue(value, unit, locale, false);
}

/** Unités longues qu'on n'affiche pas à côté d'un grand nombre (le titre les porte déjà). */
function shortenUnit(unit: string): string {
  const u = unit.trim();
  if (!u) return '';
  const hidden = ['abonnements', 'abonnements actifs', 'abonnés', 'personnes', 'habitants', 'comptes', 'nombre', 'lignes'];
  return hidden.includes(u) ? '' : u;
}

/** Axe des graphiques : notation compacte. */
export function formatAxis(value: number, unit = '', locale = 'fr'): string {
  if (PERCENT_UNITS.includes(unit)) return `${nf(locale, { maximumFractionDigits: 1 }).format(value)} %`;
  return nf(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** « 2025-T3 » → « T3 2025 » (fr) / « Q3 2025 » (en) ; « 2026-07 » → « juil. 2026 ». */
export function formatPeriod(period: string, locale = 'fr'): string {
  const q = /^(\d{4})-T([1-4])$/.exec(period);
  if (q) return locale === 'en' ? `Q${q[2]} ${q[1]}` : `T${q[2]} ${q[1]}`;
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, 1);
    return d.toLocaleDateString(locale === 'en' ? 'en-GB' : 'fr-FR', { month: 'short', year: 'numeric' });
  }
  return period;
}

export function formatChange(pct: number | null | undefined, locale = 'fr'): string | null {
  if (pct === null || pct === undefined) return null;
  const s = nf(locale, { maximumFractionDigits: 1, signDisplay: 'always' }).format(pct);
  return `${s} %`;
}
