/** Types de l'API v2 des indicateurs (backend : metricapi/api_v2.py). */

export type ChartType = 'line' | 'bar' | 'stacked' | 'area' | 'pie' | 'kpi' | 'table';
export type HealthStatus = 'good' | 'fair' | 'poor';
/** Grands domaines du catalogue (backend : PILLARS dans metricapi/constants.py). */
export type PillarSlug = 'acces' | 'prix-qualite' | 'infrastructures' | 'securite' | 'marche';

export interface IndicatorTheme {
  slug: string;
  name: string;
  description: string;
  pillar: PillarSlug | '';
  metrics: number;
}

export interface HealthRule {
  higher_is_better: boolean;
  good: number | null;
  fair: number | null;
  reference: string;
}

export interface IndicatorMeta {
  slug: string;
  name: string;
  theme: { slug: string; name: string } | null;
  pillar: PillarSlug | '';
  /** Sous-groupe (« Par opérateur »…) ; vide = indicateur principal du thème. */
  group: string;
  unit: string;
  description: string;
  source: string;
  source_url: string;
  chart_type: ChartType;
  dimension_label: string;
  headline_dimension: string;
  frequency: string;
  is_featured: boolean;
  featured_order: number;
  order: number;
  health: HealthRule | null;
}

export interface CatalogItem extends IndicatorMeta {
  values_count: number;
  first_year: number | null;
  last_year: number | null;
  dimensions: string[];
}

export interface SeriesPoint {
  period: string;
  date: string;
  year: number;
  frequency: string;
  dimension: string;
  value: number;
  note?: string;
}

export interface Series extends IndicatorMeta {
  points: SeriesPoint[];
}

export interface LatestValue {
  value: number;
  period: string;
  year: number;
  is_stale: boolean;
  previous: { value: number; period: string } | null;
  change_pct: number | null;
}

export interface SnapshotItem extends IndicatorMeta {
  latest: LatestValue | null;
}

export interface Snapshot {
  year: number | null;
  items: SnapshotItem[];
}

export interface HealthItem extends SnapshotItem {
  status: HealthStatus | null;
}

export interface HealthReport {
  year: number | null;
  counts: { good: number; fair: number; poor: number; unknown: number };
  items: HealthItem[];
}

/** Jalon de l'histoire d'Internet au Bénin (page « Histoire »). */
export interface Milestone {
  id: number;
  date: string;
  year: number;
  month: number | null;
  title: string;
  description: string;
  category: { slug: string; name: string };
  highlight: boolean;
  sources: string;
  source_url: string;
  metric: { slug: string; name: string; theme: string } | null;
}

export interface MilestonesResponse {
  categories: { slug: string; name: string }[];
  items: Milestone[];
}

export interface HealthCounts {
  good: number;
  fair: number;
  poor: number;
  unknown: number;
}

/** « Le Bénin en bref » : état et chiffres repères par domaine. */
export interface OverviewPillar {
  slug: PillarSlug;
  name: string;
  description: string;
  status: HealthStatus | null;
  score: number | null;
  counts: HealthCounts;
  themes: { slug: string; name: string; metrics: number }[];
  key_metrics: SnapshotItem[];
}

export interface Overview {
  year: number | null;
  status: HealthStatus | null;
  score: number | null;
  counts: HealthCounts;
  pillars: OverviewPillar[];
}
