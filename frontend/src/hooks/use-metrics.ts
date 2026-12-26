/**
 * Hook pour récupérer toutes les métriques du dashboard
 */

import { useState, useEffect } from 'react';
import {
  getInternetUsers,
  getDomainCount,
  getIPCount,
  getPenetration,
  getMobileCost,
} from '@/lib/metrics-service';
import { DashboardMetrics } from '@/types/metrics';

export function useMetrics() {
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    internetUsers: null,
    domainCount: null,
    ipCount: null,
    penetration: [],
    mobileCost: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    const fetchMetrics = async () => {
      setMetrics((prev) => ({ ...prev, loading: true, error: null }));

      try {
        // Récupérer toutes les métriques en parallèle
        const [internetUsers, domainCount, ipCount, penetration, mobileCost] = await Promise.all([
          getInternetUsers(),
          getDomainCount(),
          getIPCount(),
          getPenetration(),
          getMobileCost(),
        ]);

        setMetrics({
          internetUsers,
          domainCount,
          ipCount,
          penetration,
          mobileCost,
          loading: false,
          error: null,
        });
      } catch (error) {
        console.error('Erreur lors de la récupération des métriques:', error);
        setMetrics((prev) => ({
          ...prev,
          loading: false,
          error: error instanceof Error ? error.message : 'Erreur lors de la récupération des métriques',
        }));
      }
    };

    fetchMetrics();
  }, []);

  return metrics;
}

