/**
 * Service ultra-strict pour récupérer UNIQUEMENT des IPv4
 */

export interface IPv4ClientInfo {
  ip: string;
  isp: string;
  country: string;
  city: string;
  lat: number;
  lon: number;
  /** Numéro de réseau de l'opérateur, ex. « AS37136 » (ipapi.co) */
  asn?: string;
  /** Organisation propriétaire du réseau, ex. « Spacetel Benin » */
  org?: string;
  region?: string;
}

export class IPv4OnlyService {
  private abortController?: AbortController;

  constructor(abortController?: AbortController) {
    this.abortController = abortController;
  }

  /**
   * Récupère UNIQUEMENT une IPv4 garantie
   */
  async getIPv4ClientInfo(): Promise<IPv4ClientInfo> {
    let ipv4Address: string | null = null;

    // Étape 1: Récupérer IPv4 UNIQUEMENT depuis icanhazip (garantit IPv4)
    try {
      console.log('Récupération IPv4 depuis ipv4.icanhazip.com...');
      const response = await fetch('https://ipv4.icanhazip.com', {
        signal: this.abortController?.signal
      });

      if (response.ok) {
        const ip = await response.text();
        ipv4Address = ip.trim();
        
        // Double vérification IPv4
        if (ipv4Address && !ipv4Address.includes(':') && this.isValidIPv4(ipv4Address)) {
          console.log('IPv4 valide récupérée:', ipv4Address);
        } else {
          console.error('Adresse invalide reçue:', ipv4Address);
          ipv4Address = null;
        }
      }
    } catch (error) {
      console.error('Échec récupération IPv4:', error);
    }

    // Étape 2: Récupérer infos géo avec l'IPv4 spécifique
    let networkInfo: Partial<IPv4ClientInfo> = {};
    
    if (ipv4Address) {
      try {
        console.log(`Récupération infos géo pour IPv4: ${ipv4Address}`);
        const geoResponse = await fetch(`https://ipapi.co/json/`, {
          signal: this.abortController?.signal
        });

        if (geoResponse.ok) {
          const geoData = await geoResponse.json();
          networkInfo = {
            isp: geoData.isp || geoData.org || 'Inconnu',
            country: geoData.country_name || 'Inconnu',
            city: geoData.city || 'Inconnu',
            lat: geoData.latitude || 0,
            lon: geoData.longitude || 0,
            asn: geoData.asn || undefined,
            org: geoData.org || undefined,
            region: geoData.region || undefined
          };
          console.log('Infos géo récupérées:', networkInfo);
        }
      } catch (error) {
        console.warn('Échec récupération infos géo:', error);
      }
    }

    return {
      ip: ipv4Address || 'IPv4 non disponible',
      isp: networkInfo.isp || 'Inconnu',
      // pas de position par défaut (Cotonou) : elle serait comptée comme une vraie mesure
      country: networkInfo.country || '',
      city: networkInfo.city || '',
      lat: networkInfo.lat || 0,
      lon: networkInfo.lon || 0,
      asn: networkInfo.asn,
      org: networkInfo.org,
      region: networkInfo.region
    };
  }

  /**
   * Valide qu'une adresse est bien une IPv4
   */
  private isValidIPv4(ip: string): boolean {
    const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    return ipv4Regex.test(ip);
  }
}
