'use client';

import { useAsync } from '@/hooks/use-indicators';
import { buildApiUrl, requestJson } from '@/lib/api-config';
import type { Analysis, AnalysisMenuItem } from '@/types/analyses';

let request: Promise<Analysis[]> | null = null;

/** Menu des analyses, publié par l'API ; une seule requête pour le menu et la page. */
function load(): Promise<Analysis[]> {
  request ??= requestJson<AnalysisMenuItem[]>(buildApiUrl('/api/menu/'))
    .then((items) =>
      items
        .flatMap((i) => [i, ...(Array.isArray(i.children) ? i.children : [])])
        // une sous-analyse peut figurer aussi à la racine
        .filter((i, n, all) => i.is_active && i.widget_uuid && all.findIndex((x) => x.id === i.id) === n)
        .sort((a, b) => a.order - b.order)
        .map((i) => ({ id: String(i.id), label: i.title, dashboardId: i.widget_uuid as string })),
    )
    .catch((error) => {
      request = null;
      throw error;
    });
  return request;
}

export function useAnalyses() {
  const { data, ...state } = useAsync(load, 'analyses');
  return { ...state, analyses: data ?? [] };
}
