/**
 * Hook personnalisé pour récupérer l'adresse IP de l'utilisateur
 * Utilise le service IPv4 strict pour garantir une IPv4
 */

import { useState, useEffect } from 'react';
import { IPv4OnlyService } from '@/lib/ipv4-only-service';

export interface UserIPInfo {
  ip: string;
  isp: string;
  country: string;
  city: string;
  lat: number;
  lon: number;
  asn?: string;
  org?: string;
  region?: string;
}

export function useUserIP() {
  const [ipInfo, setIpInfo] = useState<UserIPInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const abortController = new AbortController();

    const fetchUserIP = async () => {
      try {
        setLoading(true);
        setError(null);

        console.log('Récupération de l\'IP utilisateur pour le Dashboard...');
        
        const ipv4Service = new IPv4OnlyService(abortController);
        const clientInfo = await ipv4Service.getIPv4ClientInfo();

        if (mounted) {
          setIpInfo({
            ip: clientInfo.ip,
            isp: clientInfo.isp,
            country: clientInfo.country,
            city: clientInfo.city,
            lat: clientInfo.lat,
            lon: clientInfo.lon,
            asn: clientInfo.asn,
            org: clientInfo.org,
            region: clientInfo.region
          });
          
          console.log('IP utilisateur récupérée pour Dashboard:', clientInfo.ip);
        }
      } catch (err) {
        console.error('Erreur lors de la récupération de l\'IP utilisateur:', err);
        
        if (mounted) {
          setError('Impossible de récupérer l\'adresse IP');
          // aucune valeur inventée : une fausse position (Cotonou) fausserait la carte des mesures
          setIpInfo({
            ip: '',
            isp: 'Inconnu',
            country: '',
            city: '',
            lat: 0,
            lon: 0
          });
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    // Démarrer la récupération après un petit délai pour éviter les appels trop précoces
    const timer = setTimeout(fetchUserIP, 500);

    return () => {
      mounted = false;
      abortController.abort();
      clearTimeout(timer);
    };
  }, []);

  return {
    ipInfo,
    loading,
    error,
    refetch: () => {
      setLoading(true);
      setError(null);
      // Relancer la récupération
      const fetchUserIP = async () => {
        try {
          const ipv4Service = new IPv4OnlyService();
          const clientInfo = await ipv4Service.getIPv4ClientInfo();
          setIpInfo({
            ip: clientInfo.ip,
            isp: clientInfo.isp,
            country: clientInfo.country,
            city: clientInfo.city,
            lat: clientInfo.lat,
            lon: clientInfo.lon
          });
        } catch {
          setError('Impossible de récupérer l\'adresse IP');
        } finally {
          setLoading(false);
        }
      };
      fetchUserIP();
    }
  };
}
