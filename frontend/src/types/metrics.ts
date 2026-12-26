/**
 * Types pour les métriques du dashboard
 */

// Structure de base d'une réponse de métrique
export interface MetricValue {
  pk: number;
  data: Record<string, unknown>;
  date: string;
}

// Types spécifiques pour chaque métrique

// Nombre d'internautes
export interface InternetUsersData {
  total_internet_fixe_users: number;
  total_internet_mobile_users: number;
}

export interface InternetUsersMetric extends Omit<MetricValue, 'data'> {
  data: InternetUsersData;
}

// Nombre de domaines actifs
export interface DomainValueItem {
  label: string;
  value: number;
}

export interface DomainData {
  value: DomainValueItem[];
}

export interface DomainMetric extends Omit<MetricValue, 'data'> {
  data: DomainData;
}

// Nombre d'IPs (IPv4 et IPv6)
export interface IPCountData {
  value: number;
}

export interface IPCountMetric extends Omit<MetricValue, 'data'> {
  data: IPCountData;
}

// Taux de pénétration
export interface PenetrationValueItem {
  label: 'internet_fixe' | 'internet_mobile';
  value: number;
}

export interface PenetrationData {
  value: PenetrationValueItem[];
}

export interface PenetrationMetric extends Omit<MetricValue, 'data'> {
  data: PenetrationData;
}

// Coût d'un GB mobile
export interface MobileCostValueItem {
  label: string; // MOOV, MTN, etc.
  value: number;
}

export interface MobileCostData {
  value: MobileCostValueItem[];
}

export interface MobileCostMetric extends Omit<MetricValue, 'data'> {
  data: MobileCostData;
}

// Types pour les données transformées (après parsing)

export interface ParsedInternetUsers {
  total: number;
  fixe: number;
  mobile: number;
  date: string;
}

export interface ParsedDomainCount {
  total: number;
  date: string;
  growthPercentage: number | null; // Pourcentage de croissance depuis la première année
  referenceYear: string | null; // Année de référence (première année de collecte)
  referenceValue: number | null; // Valeur de référence pour le calcul
}

export interface ParsedIPCount {
  ipv4: number;
  ipv6: number;
  date: string;
}

export interface ParsedPenetrationData {
  year: string;
  fixe: number;
  mobile: number;
}

export interface ParsedMobileCost {
  operator: string;
  cost: number;
}

// Type pour toutes les métriques du dashboard
export interface DashboardMetrics {
  internetUsers: ParsedInternetUsers | null;
  domainCount: ParsedDomainCount | null;
  ipCount: ParsedIPCount | null;
  penetration: ParsedPenetrationData[];
  mobileCost: ParsedMobileCost[];
  loading: boolean;
  error: string | null;
}

