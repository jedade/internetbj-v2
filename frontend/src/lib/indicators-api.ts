/**
 * Client de l'API v2 des indicateurs (lecture publique).
 * Les réponses sont gardées en mémoire quelques minutes : naviguer entre les thèmes
 * ou revenir sur une année déjà vue ne refait pas d'appel réseau.
 */
import { buildApiUrl } from '@/lib/api-config';
import type {
  CatalogItem,
  HealthReport,
  IndicatorTheme,
  MilestonesResponse,
  Overview,
  Series,
  Snapshot,
} from '@/types/indicators';

const BASE = '/api/v2';
const TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { at: number; data: Promise<unknown> }>();

function qs(params: Record<string, string | number | undefined | null>): string {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
}

async function get<T>(path: string): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data as Promise<T>;
  const data = fetch(buildApiUrl(`${BASE}${path}`), { headers: { Accept: 'application/json' } }).then(async (r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  });
  cache.set(path, { at: Date.now(), data });
  data.catch(() => cache.delete(path)); // ne pas garder une erreur en cache
  return data as Promise<T>;
}

export const indicatorsApi = {
  themes: () => get<IndicatorTheme[]>('/themes/'),
  catalog: (params: { theme?: string; q?: string; featured?: boolean } = {}) =>
    get<CatalogItem[]>(`/catalog/${qs({ theme: params.theme, q: params.q, featured: params.featured ? 1 : undefined })}`),
  series: (metrics: string[], params: { from?: number; to?: number; frequency?: string; dimension?: string } = {}) =>
    get<{ series: Series[]; missing: string[] }>(
      `/series/${qs({ metrics: metrics.join(','), from: params.from, to: params.to, frequency: params.frequency, dimension: params.dimension })}`,
    ),
  years: (metrics: string[] = []) => get<number[]>(`/years/${qs({ metrics: metrics.join(',') })}`),
  snapshot: (year?: number | null, metrics: string[] = []) =>
    get<Snapshot>(`/snapshot/${qs({ year: year ?? undefined, metrics: metrics.join(',') })}`),
  overview: (year?: number | null) => get<Overview>(`/overview/${qs({ year: year ?? undefined })}`),
  milestones: () => get<MilestonesResponse>('/milestones/'),
  health: (year?: number | null) => get<HealthReport>(`/health/${qs({ year: year ?? undefined })}`),
  /** URL de téléchargement (le navigateur télécharge directement le fichier). */
  exportUrl: (params: { metrics?: string[]; theme?: string; from?: number; to?: number; format: 'csv' | 'xlsx' | 'json' }) =>
    buildApiUrl(
      `${BASE}/export/${qs({ metrics: params.metrics?.join(','), theme: params.theme, from: params.from, to: params.to, format: params.format })}`,
    ),
};
