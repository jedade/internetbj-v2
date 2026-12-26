/** Hooks de chargement des données d'indicateurs (API v2). */
import { useEffect, useState } from 'react';
import { indicatorsApi } from '@/lib/indicators-api';
import type { CatalogItem, HealthReport, IndicatorTheme, MilestonesResponse, Overview, Series, Snapshot } from '@/types/indicators';

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/** Exécute `load` à chaque changement de `key` ; ignore les réponses arrivées trop tard. */
export function useAsync<T>(load: (() => Promise<T>) | null, key: string): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ data: null, loading: !!load, error: null });
  useEffect(() => {
    if (!load) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    load()
      .then((data) => alive && setState({ data, loading: false, error: null }))
      .catch((e: unknown) => alive && setState({ data: null, loading: false, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

export const useThemes = () => useAsync<IndicatorTheme[]>(() => indicatorsApi.themes(), 'themes');

export const useCatalog = (theme?: string, q?: string) =>
  useAsync<CatalogItem[]>(() => indicatorsApi.catalog({ theme, q }), `catalog:${theme ?? ''}:${q ?? ''}`);

export const useYears = () => useAsync<number[]>(() => indicatorsApi.years(), 'years');

export const useSnapshot = (year: number | null) =>
  useAsync<Snapshot>(() => indicatorsApi.snapshot(year), `snapshot:${year ?? ''}`);

export const useHealth = (year: number | null) =>
  useAsync<HealthReport>(() => indicatorsApi.health(year), `health:${year ?? ''}`);

export const useSeries = (metrics: string[], from?: number, to?: number) =>
  useAsync<{ series: Series[]; missing: string[] }>(
    metrics.length ? () => indicatorsApi.series(metrics, { from, to }) : null,
    `series:${metrics.join(',')}:${from ?? ''}:${to ?? ''}`,
  );

export function useMilestones(): AsyncState<MilestonesResponse> {
  return useAsync(() => indicatorsApi.milestones(), 'milestones');
}

export function useOverview(year?: number | null): AsyncState<Overview> {
  return useAsync(() => indicatorsApi.overview(year), `overview:${year ?? ''}`);
}
