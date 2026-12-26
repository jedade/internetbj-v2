/**
 * Ce que le navigateur garde pour les mesures : un identifiant anonyme et la dernière position
 * choisie (GPS ou commune). Tout reste dans le navigateur ; seules les mesures envoyées partent.
 */
import { detectOperator } from '@/lib/operators';
import type { CommuneRef, LocationSource, MeasurementPayload } from '@/lib/measures-api';
import { measuresApi } from '@/lib/measures-api';

const CLIENT_KEY = 'ibj-client-id';
const LOCATION_KEY = 'ibj-measure-location';
// au-delà, une position GPS est redemandée (la personne a pu se déplacer)
export const GPS_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export interface MeasureLocation {
  source: LocationSource;
  lat?: number;
  lon?: number;
  accuracy?: number;
  commune: CommuneRef | null;
  at: number;
}

export interface NetworkInfo {
  isp?: string;
  org?: string;
  asn?: string;
  city?: string;
  lat?: number;
  lon?: number;
}

export function clientId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem(CLIENT_KEY);
  if (!id) {
    id = crypto.randomUUID().replace(/-/g, '');
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
}

export function loadLocation(): MeasureLocation | null {
  if (typeof window === 'undefined') return null;
  try {
    const loc = JSON.parse(localStorage.getItem(LOCATION_KEY) || 'null') as MeasureLocation | null;
    if (loc?.source === 'gps' && Date.now() - loc.at > GPS_MAX_AGE_MS) {
      localStorage.removeItem(LOCATION_KEY); // position périmée : on ne la garde pas
      return null;
    }
    return loc;
  } catch {
    return null;
  }
}

export function saveLocation(loc: MeasureLocation | null) {
  if (loc) localStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
  else localStorage.removeItem(LOCATION_KEY);
  window.dispatchEvent(new Event('ibj-location'));
}

/**
 * Envoie une mesure avec la meilleure localisation disponible :
 * position de l'appareil > commune choisie > géolocalisation IP (approximative).
 */
const round2 = (v?: number) => (typeof v === 'number' && Number.isFinite(v) && v !== 0 ? Math.round(v * 100) / 100 : undefined);

export async function submitMeasurement(
  base: Omit<MeasurementPayload, 'location_source' | 'client_id'>,
  net: NetworkInfo = {},
) {
  const loc = loadLocation();
  const op = detectOperator(net.isp, net.org);
  const where: Partial<MeasurementPayload> =
    loc?.source === 'gps'
      ? { location_source: 'gps', lat: round2(loc.lat), lon: round2(loc.lon), accuracy_m: loc.accuracy ? Math.round(loc.accuracy) : null }
      : loc?.source === 'manual' && loc.commune
        ? { location_source: 'manual', commune: loc.commune.code }
        : (net.lat && net.lon) || net.city
          ? { location_source: 'ip', city: net.city, lat: round2(net.lat), lon: round2(net.lon) }
          : { location_source: 'none' };
  return measuresApi.submit({
    ...base,
    ...where,
    location_source: where.location_source ?? 'none',
    isp: net.isp?.slice(0, 160),
    asn: net.asn,
    operator: op?.key ?? '',
    access_type: op?.kind ?? 'unknown',
    client_id: clientId(),
  });
}
