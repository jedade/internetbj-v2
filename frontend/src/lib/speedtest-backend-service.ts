/**
 * Service pour sauvegarder les résultats de speedtest vers le backend
 */

import { buildApiUrl } from './api-config';
import { SpeedTestHistoryItem } from './speed-test-history';
import { submitMeasurement } from './measure-client';

const SPEEDTEST_METRIC_ID = 68;
const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 2000, 4000]; // Backoff exponentiel en ms

export interface SpeedTestBackendPayload {
  frequency: string;
  frequency_value: string; // ISO timestamp
  metric: number;
  data: {
    ping: number;
    jitter: number;
    download: number;
    upload: number;
    server: {
      id: string;
      name: string;
      country: string;
      city: string;
      host: string;
      ping: number;
      distance: number;
    };
    client: {
      ip: string;
      isp: string;
      country: string;
      city: string;
      lat: number;
      lon: number;
    };
  };
}

/**
 * Convertit un SpeedTestHistoryItem en payload pour le backend
 */
function convertToBackendPayload(item: SpeedTestHistoryItem): SpeedTestBackendPayload {
  if (!item.server || !item.client) {
    throw new Error('Les données server et client sont requises pour la synchronisation');
  }

  return {
    frequency: 'day',
    frequency_value: item.timestamp.toISOString(),
    metric: SPEEDTEST_METRIC_ID,
    data: {
      ping: item.ping,
      jitter: item.jitter,
      download: item.download,
      upload: item.upload,
      server: {
        id: item.server.id,
        name: item.server.name,
        country: item.server.country,
        city: item.server.city,
        host: item.server.host,
        ping: item.server.ping,
        distance: item.server.distance
      },
      client: {
        ip: item.client.ip,
        isp: item.client.isp,
        country: item.client.country,
        city: item.client.city,
        lat: item.client.lat,
        lon: item.client.lon
      }
    }
  };
}

/**
 * Sauvegarde un résultat de speedtest vers le backend
 * @param item L'élément d'historique à synchroniser
 * @param retryCount Nombre de tentatives déjà effectuées (pour retry)
 * @returns true si la sauvegarde a réussi, false sinon
 */
export async function saveSpeedTestResult(
  item: SpeedTestHistoryItem,
  retryCount: number = 0
): Promise<boolean> {
  try {
    // Vérifier que les données nécessaires sont présentes
    if (!item.server || !item.client) {
      console.warn('Impossible de synchroniser le test: données server/client manquantes', item.id);
      return false;
    }

    // Mesures v2 : position de l'appareil ou commune choisie, à défaut géolocalisation IP.
    // L'adresse IP n'est pas envoyée (le serveur n'en garde qu'une empreinte).
    await submitMeasurement(
      {
        kind: 'speed',
        measured_at: new Date(item.timestamp).toISOString(),
        download_mbps: item.download,
        upload_mbps: item.upload,
        ping_ms: item.ping,
        jitter_ms: item.jitter,
        server: `${item.server.name} ${item.server.city}`.trim().slice(0, 160),
        results: { packet_loss: item.packetLoss ?? null },
      },
      { isp: item.client.isp, city: item.client.city, lat: item.client.lat, lon: item.client.lon },
    );

    return true;
  } catch (error) {
    console.error(`Erreur lors de la sauvegarde du test ${item.id}:`, error);

    // Retry avec backoff exponentiel
    if (retryCount < MAX_RETRIES) {
      const delay = RETRY_DELAYS[retryCount] || RETRY_DELAYS[RETRY_DELAYS.length - 1];
      console.log(`Nouvelle tentative dans ${delay}ms... (${retryCount + 1}/${MAX_RETRIES})`);
      
      await new Promise(resolve => setTimeout(resolve, delay));
      return saveSpeedTestResult(item, retryCount + 1);
    }

    console.error(`Échec de la sauvegarde après ${MAX_RETRIES} tentatives pour le test ${item.id}`);
    return false;
  }
}

