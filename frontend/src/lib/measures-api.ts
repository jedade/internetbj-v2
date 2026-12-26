/**
 * Client de l'API v2 des mesures citoyennes : communes, localisation, envoi, carte.
 */
import { buildApiUrl } from '@/lib/api-config';

export type MeasureKind = 'speed' | 'dns' | 'ipv6' | 'rpki' | 'web' | 'access';
export type LocationSource = 'gps' | 'manual' | 'ip' | 'none';

export interface CommuneRef {
  code: string;
  name: string;
  department: string;
}

export interface CommuneFeature {
  type: 'Feature';
  properties: CommuneRef & { centroid: [number, number] };
  geometry: { type: 'Polygon'; coordinates: [number, number][][] };
}

export interface CommunesGeo {
  type: 'FeatureCollection';
  source: string;
  features: CommuneFeature[];
}

export interface MapStats {
  count: number;
  last_at: string | null;
  download_median?: number | null;
  upload_median?: number | null;
  ping_median?: number | null;
  share_true?: number | null;
}

export interface MapData {
  kind: MeasureKind;
  days: number;
  min_measures: number;
  national: MapStats;
  located: number;
  location_sources: Partial<Record<LocationSource, number>>;
  communes: Record<string, MapStats & { operators: Record<string, MapStats> }>;
  generated_at: string;
}

export interface MeasurementPayload {
  kind: MeasureKind;
  measured_at?: string;
  location_source: LocationSource;
  lat?: number | null;
  lon?: number | null;
  accuracy_m?: number | null;
  commune?: string;
  city?: string;
  isp?: string;
  asn?: string;
  operator?: string;
  access_type?: 'mobile' | 'fixe' | 'unknown';
  download_mbps?: number | null;
  upload_mbps?: number | null;
  ping_ms?: number | null;
  jitter_ms?: number | null;
  results?: Record<string, unknown>;
  server?: string;
  client_id?: string;
}

let communesPromise: Promise<CommunesGeo> | null = null;

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(buildApiUrl(`/api/v2${path}`), { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export const measuresApi = {
  /** Géométrie des 77 communes (gardée en mémoire : elle ne change pas). */
  communes: (): Promise<CommunesGeo> => {
    communesPromise ??= getJson<CommunesGeo>('/communes/').catch((e) => {
      communesPromise = null;
      throw e;
    });
    return communesPromise;
  },
  locate: (lat: number, lon: number) =>
    getJson<{ commune: CommuneRef | null; in_benin: boolean }>(`/communes/locate/?lat=${lat}&lon=${lon}`),
  map: (params: { kind?: MeasureKind; days?: number; operator?: string; access?: string } = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v !== undefined && v !== '' && q.set(k, String(v)));
    return getJson<MapData>(`/map/?${q.toString()}`);
  },
  submit: async (payload: MeasurementPayload) => {
    const r = await fetch(buildApiUrl('/api/v2/measurements/'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${await r.text()}`);
    return (await r.json()) as { id: string; commune: CommuneRef | null; location_source: LocationSource };
  },
};
