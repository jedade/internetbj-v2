/**
 * Configuration de l'API pour les analyses
 */

import { SupersetGuestTokenResponse } from '@/types/analyses';

// Configuration de base de l'API
export const API_CONFIG = {
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000',
  timeout: 30000,
  retries: 3,
};

// Endpoints de l'API
export const API_ENDPOINTS = {
  // Menu des analyses
  menu: '/api/menu/',
  menuToken: (dashboardUuid: string) => `/api/menu/get_token/?dashboard_uuid=${encodeURIComponent(dashboardUuid)}`,
  
  // Analyses (legacy - à supprimer si plus utilisé)
  analyses: {
    list: '/analyses',
    detail: (id: string) => `/analyses/${id}`,
    dashboard: (id: string) => `/analyses/${id}/dashboard`,
  },
  
  // Superset
  superset: {
    // jeton invité délivré uniquement par le backend (API_ENDPOINTS.menuToken)
    embed: (dashboardId: string) => `/superset/dashboard/${dashboardId}/embed`,
  },
  
  // Mesures
  measures: {
    list: '/measures',
    stats: '/measures/stats',
  },
  
  // Authentification
  auth: {
    activation: '/auth/users/activation/',
  },
  
  // Métriques
  metrics: {
    internetUsers: (frequency: string = 'month') => `/api/metricvalues/?frequency=${frequency}&metric=total_internet_users__fixe_mobile`,
    domainCount: (frequency: string = 'year') => `/api/metricvalues/?frequency=${frequency}&metric=active_bj_domaine_name_growth`,
    ipv4Count: (frequency: string = 'day') => `/api/metricvalues/?frequency=${frequency}&metric=ipv4_count`,
    ipv6Count: (frequency: string = 'day') => `/api/metricvalues/?frequency=${frequency}&metric=ipv6_count`,
    penetration: (frequency: string = 'year') => `/api/metricvalues/?frequency=${frequency}&metric=internet_penetration_contry_wide`,
    mobileCost: (frequency: string = 'year') => `/api/metricvalues/?frequency=${frequency}&metric=cost_of_giga`,
    speedtest: '/api/metricvalues/',
  },
} as const;

/**
 * Fonction utilitaire pour construire les URLs complètes
 */
export function buildApiUrl(endpoint: string): string {
  return `${API_CONFIG.baseUrl}${endpoint}`;
}

/**
 * Configuration par défaut pour les requêtes fetch
 */
export const DEFAULT_FETCH_OPTIONS: RequestInit = {
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
};

/**
 * Fonction utilitaire pour les appels API avec gestion d'erreurs
 */
export async function apiCall<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = buildApiUrl(endpoint);
  const config = {
    ...DEFAULT_FETCH_OPTIONS,
    ...options,
    headers: {
      ...DEFAULT_FETCH_OPTIONS.headers,
      ...options.headers,
    },
  };

  try {
    const response = await fetch(url, config);
    
    if (!response.ok) {
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    return data;
  } catch (error) {
    console.error(`API call failed for ${endpoint}:`, error);
    throw error;
  }
}

/**
 * Configuration Superset
 */
export const SUPERSET_CONFIG = {
  baseUrl: process.env.NEXT_PUBLIC_SUPERSET_URL || 'https://superset.example.com',
  guestTokenEndpoint: '/api/v1/security/guest_token/',
  dashboardEmbedPath: '/superset/dashboard',
  
  // Paramètres d'embedding
  embedParams: {
    standalone: '3',
    show_filters: '1',
    expand_filters: '1',
  },
  
  // Configuration du token invité
  guestTokenConfig: {
    user: {
      username: 'guest',
      first_name: 'Guest',
      last_name: 'User',
    },
    resources: [
      {
        type: 'dashboard',
        id: '*', // Accès à tous les dashboards (à restreindre en production)
      },
    ],
    rls: [], // Row Level Security rules
  },
};

/**
 * Fonction pour récupérer le token invité Superset
 */
export async function getSupersetGuestToken(dashboardUuid: string): Promise<string> {
  try {
    const endpoint = API_ENDPOINTS.menuToken(dashboardUuid);
    const response = await apiCall<SupersetGuestTokenResponse>(endpoint);
    
    if (!response.token) {
      throw new Error('Token non trouvé dans la réponse de l\'API');
    }
    
    return response.token;
  } catch (error) {
    console.error('Erreur lors de la récupération du token invité:', error);
    // pas de jeton de secours dans le code public : seul le serveur délivre des jetons invités
    throw new Error(`Impossible de récupérer le token invité: ${error instanceof Error ? error.message : 'Erreur inconnue'}`);
  }
}

/**
 * Fonction pour générer l'URL d'embedding Superset
 */
export function buildSupersetEmbedUrl(
  dashboardId: string,
  additionalParams: Record<string, string> = {}
): string {
  const params = new URLSearchParams({
    ...SUPERSET_CONFIG.embedParams,
    ...additionalParams,
  });
  
  return `${SUPERSET_CONFIG.baseUrl}${SUPERSET_CONFIG.dashboardEmbedPath}/${dashboardId}/?${params.toString()}`;
}
