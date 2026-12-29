'use client';

/** Chargement des données d'indicateurs (API v2). */
import { useCallback, useEffect, useState } from 'react';
import { indicatorsApi } from '@/lib/indicators-api';
import type { CatalogItem, HealthReport, IndicatorTheme, MilestonesResponse, Overview, Series, Snapshot } from '@/types/indicators';

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  /** vrai si le chargement a échoué */
  error: boolean;
  retry: () => void;
}

type Result<T> = { key: string; data: T | null; error: boolean };

/**
 * Exécute `load` à chaque changement de `key` ; ignore les réponses arrivées trop tard.
 * Pendant un rechargement, `data` garde la réponse précédente : l'écran ne clignote pas.
 */
export function useAsync<T>(load: (() => Promise<T>) | null, key: string): AsyncState<T> {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result<T>>({ key: '', data: null, error: false });
  const run = `${key}#${attempt}`;
  const enabled = !!load;
  useEffect(() => {
    if (!load) return;
    let alive = true;
    load()
      .then((data) => alive && setResult({ key: run, data, error: false }))
      .catch(() => alive && setResult({ key: run, data: null, error: true }));
    return () => {
      alive = false;
    };
    // `load` change à chaque rendu : c'est `key` qui décide d'un nouveau chargement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, enabled]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const settled = result.key === run;
  return { data: enabled ? result.data : null, loading: enabled && !settled, error: enabled && settled && result.error, retry };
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
