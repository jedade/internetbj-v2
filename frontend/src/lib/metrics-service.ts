/**
 * Service pour récupérer et parser les métriques du dashboard
 */

import { apiCall, API_ENDPOINTS } from './api-config';
import {
  InternetUsersMetric,
  DomainMetric,
  IPCountMetric,
  PenetrationMetric,
  MobileCostMetric,
  ParsedInternetUsers,
  ParsedDomainCount,
  ParsedIPCount,
  ParsedPenetrationData,
  ParsedMobileCost,
} from '@/types/metrics';

/**
 * Récupère le nombre d'internautes au Bénin
 * Récupère le dernier élément et fait la somme de total_internet_fixe_users et total_internet_mobile_users
 */
export async function getInternetUsers(): Promise<ParsedInternetUsers | null> {
  try {
    const endpoint = API_ENDPOINTS.metrics.internetUsers('month');
    const response = await apiCall<InternetUsersMetric[]>(endpoint);
    
    if (!response || response.length === 0) {
      return null;
    }
    
    // Récupérer le dernier élément
    const lastItem = response[response.length - 1];
    const data = lastItem.data;
    
    const fixe = typeof data.total_internet_fixe_users === 'number' ? data.total_internet_fixe_users : 0;
    const mobile = typeof data.total_internet_mobile_users === 'number' ? data.total_internet_mobile_users : 0;
    
    return {
      total: fixe + mobile,
      fixe,
      mobile,
      date: lastItem.date,
    };
  } catch (error) {
    console.error('Erreur lors de la récupération du nombre d\'internautes:', error);
    return null;
  }
}

/**
 * Récupère le nombre de domaines actifs en .bj
 * Récupère le dernier élément et prend la valeur "Total" dans data.value
 * Calcule également le pourcentage de croissance depuis la première année de collecte
 */
export async function getDomainCount(): Promise<ParsedDomainCount | null> {
  try {
    const endpoint = API_ENDPOINTS.metrics.domainCount('year');
    const response = await apiCall<DomainMetric[]>(endpoint);
    
    if (!response || response.length === 0) {
      return null;
    }
    
    // Trier les données par date pour s'assurer d'avoir le bon ordre
    const sortedResponse = [...response].sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return dateA - dateB;
    });
    
    // Récupérer le dernier élément (valeur actuelle)
    const lastItem = sortedResponse[sortedResponse.length - 1];
    const lastValueArray = lastItem.data.value;
    
    if (!Array.isArray(lastValueArray)) {
      return null;
    }
    
    // Trouver l'élément avec label "Total" pour la valeur actuelle
    const currentTotalItem = lastValueArray.find((item: { label: string; value: number }) => item.label === 'Total');
    
    if (!currentTotalItem || typeof currentTotalItem.value !== 'number') {
      return null;
    }
    
    const currentTotal = currentTotalItem.value;
    const currentDate = lastItem.date;
    
    // Calculer le pourcentage de croissance si on a au moins 2 points de données
    let growthPercentage: number | null = null;
    let referenceYear: string | null = null;
    let referenceValue: number | null = null;
    
    if (sortedResponse.length >= 2) {
      // Récupérer le premier élément (première année de collecte)
      const firstItem = sortedResponse[0];
      const firstValueArray = firstItem.data.value;
      
      if (Array.isArray(firstValueArray)) {
        const firstTotalItem = firstValueArray.find((item: { label: string; value: number }) => item.label === 'Total');
        
        if (firstTotalItem && typeof firstTotalItem.value === 'number' && firstTotalItem.value > 0) {
          referenceValue = firstTotalItem.value;
          referenceYear = new Date(firstItem.date).getFullYear().toString();
          
          // Calculer le pourcentage de croissance
          growthPercentage = ((currentTotal - referenceValue) / referenceValue) * 100;
        }
      }
    }
    
    return {
      total: currentTotal,
      date: currentDate,
      growthPercentage,
      referenceYear,
      referenceValue,
    };
  } catch (error) {
    console.error('Erreur lors de la récupération du nombre de domaines:', error);
    return null;
  }
}

/**
 * Récupère le nombre d'adresses IP IPv4
 * Récupère le dernier élément et prend data.value
 * Note: La réponse peut être un tableau imbriqué [[...]]
 */
export async function getIPv4Count(): Promise<number | null> {
  try {
    const endpoint = API_ENDPOINTS.metrics.ipv4Count('day');
    const response = await apiCall<IPCountMetric[] | IPCountMetric[][]>(endpoint);
    
    if (!response || (Array.isArray(response) && response.length === 0)) {
      return null;
    }
    
    // Gérer le cas où la réponse est un tableau imbriqué
    let dataArray: IPCountMetric[];
    if (Array.isArray(response) && response.length > 0 && Array.isArray(response[0])) {
      // Tableau imbriqué [[...]]
      dataArray = (response as unknown as IPCountMetric[][])[0];
    } else {
      // Tableau simple [...]
      dataArray = response as IPCountMetric[];
    }
    
    if (!dataArray || dataArray.length === 0) {
      return null;
    }
    
    // Récupérer le dernier élément
    const lastItem = dataArray[dataArray.length - 1];
    const value = lastItem.data.value;
    
    return typeof value === 'number' ? value : null;
  } catch (error) {
    console.error('Erreur lors de la récupération du nombre d\'IPs IPv4:', error);
    return null;
  }
}

/**
 * Récupère le nombre d'adresses IP IPv6
 * Récupère le dernier élément et prend data.value
 * Note: La réponse peut être un tableau imbriqué [[...]]
 */
export async function getIPv6Count(): Promise<number | null> {
  try {
    const endpoint = API_ENDPOINTS.metrics.ipv6Count('day');
    const response = await apiCall<IPCountMetric[] | IPCountMetric[][]>(endpoint);
    
    if (!response || (Array.isArray(response) && response.length === 0)) {
      return null;
    }
    
    // Gérer le cas où la réponse est un tableau imbriqué
    let dataArray: IPCountMetric[];
    if (Array.isArray(response) && response.length > 0 && Array.isArray(response[0])) {
      // Tableau imbriqué [[...]]
      dataArray = (response as unknown as IPCountMetric[][])[0];
    } else {
      // Tableau simple [...]
      dataArray = response as IPCountMetric[];
    }
    
    if (!dataArray || dataArray.length === 0) {
      return null;
    }
    
    // Récupérer le dernier élément
    const lastItem = dataArray[dataArray.length - 1];
    const value = lastItem.data.value;
    
    return typeof value === 'number' ? value : null;
  } catch (error) {
    console.error('Erreur lors de la récupération du nombre d\'IPs IPv6:', error);
    return null;
  }
}

/**
 * Récupère le nombre total d'IPs (IPv4 et IPv6)
 */
export async function getIPCount(): Promise<ParsedIPCount | null> {
  try {
    const [ipv4, ipv6] = await Promise.all([getIPv4Count(), getIPv6Count()]);
    
    if (ipv4 === null && ipv6 === null) {
      return null;
    }
    
    return {
      ipv4: ipv4 ?? 0,
      ipv6: ipv6 ?? 0,
      date: new Date().toISOString(), // Date actuelle car on combine deux sources
    };
  } catch (error) {
    console.error('Erreur lors de la récupération du nombre d\'IPs:', error);
    return null;
  }
}

/**
 * Récupère le taux de pénétration d'internet au Bénin
 * Utilise toute la liste pour afficher l'évolution par année
 */
export async function getPenetration(): Promise<ParsedPenetrationData[]> {
  try {
    const endpoint = API_ENDPOINTS.metrics.penetration('year');
    const response = await apiCall<PenetrationMetric[]>(endpoint);
    
    if (!response || response.length === 0) {
      return [];
    }
    
    // Transformer les données pour le graphique
    return response.map((item) => {
      const valueArray = item.data.value;
      const year = new Date(item.date).getFullYear().toString();
      
      let fixe = 0;
      let mobile = 0;
      
      if (Array.isArray(valueArray)) {
        const fixeItem = valueArray.find((v: { label: string; value: number }) => v.label === 'internet_fixe');
        const mobileItem = valueArray.find((v: { label: string; value: number }) => v.label === 'internet_mobile');
        
        fixe = fixeItem && typeof fixeItem.value === 'number' ? fixeItem.value : 0;
        mobile = mobileItem && typeof mobileItem.value === 'number' ? mobileItem.value : 0;
      }
      
      return {
        year,
        fixe,
        mobile,
      };
    }).sort((a, b) => a.year.localeCompare(b.year)); // Trier par année
  } catch (error) {
    console.error('Erreur lors de la récupération du taux de pénétration:', error);
    return [];
  }
}

/**
 * Récupère le coût d'un GB internet mobile
 * Récupère le dernier élément et utilise tous les éléments dans data.value pour présenter la valeur par label
 */
export async function getMobileCost(): Promise<ParsedMobileCost[]> {
  try {
    const endpoint = API_ENDPOINTS.metrics.mobileCost('year');
    const response = await apiCall<MobileCostMetric[]>(endpoint);
    
    if (!response || response.length === 0) {
      return [];
    }
    
    // Récupérer le dernier élément
    const lastItem = response[response.length - 1];
    const valueArray = lastItem.data.value;
    
    if (!Array.isArray(valueArray)) {
      return [];
    }
    
    // Transformer en format ParsedMobileCost
    return valueArray
      .filter((item: { label: string; value: number }) => 
        item.label && typeof item.value === 'number'
      )
      .map((item: { label: string; value: number }) => ({
        operator: item.label,
        cost: item.value,
      }));
  } catch (error) {
    console.error('Erreur lors de la récupération du coût mobile:', error);
    return [];
  }
}

