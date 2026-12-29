/**
 * Ce que le navigateur garde pour les mesures : un identifiant anonyme et la dernière position
 * choisie (GPS ou commune). Tout reste dans le navigateur ; seules les mesures envoyées partent.
 */
import type { ClientInfo } from '@/lib/client-info';
import { measuresApi, type CommuneRef, type LocationSource, type MeasurementPayload } from '@/lib/measures-api';
import { detectOperator } from '@/lib/operators';
import { uuid } from '@/lib/uuid';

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

/** Partie d'une mesure qui dépend du lieu et du réseau, figée au moment du test. */
export type MeasurementPlace = Pick<
  MeasurementPayload,
  'location_source' | 'lat' | 'lon' | 'accuracy_m' | 'commune' | 'city' | 'country' | 'isp' | 'asn' | 'operator' | 'access_type'
>;

let memoryId = '';

export function clientId(): string {
  try {
    const saved = localStorage.getItem(CLIENT_KEY);
    if (saved) return saved;
    memoryId ||= uuid().replace(/-/g, '');
    localStorage.setItem(CLIENT_KEY, memoryId);
  } catch {
    memoryId ||= uuid().replace(/-/g, '');
  }
  return memoryId;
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
  try {
    if (loc) localStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
    else localStorage.removeItem(LOCATION_KEY);
  } catch {
    // stockage interdit : la mesure partira sans position choisie
  }
  window.dispatchEvent(new Event('ibj-location'));
}

const round2 = (v?: number) => (typeof v === 'number' && Number.isFinite(v) && v !== 0 ? Math.round(v * 100) / 100 : undefined);

/** Meilleure localisation disponible : position de l'appareil > commune choisie > adresse IP (approximative). */
export function placeOf(net: Partial<ClientInfo>, loc: MeasureLocation | null = loadLocation()): MeasurementPlace {
  const op = detectOperator(net.isp, net.org);
  const network = {
    country: net.country || undefined,
    isp: net.isp?.slice(0, 160) || undefined,
    asn: net.asn || undefined,
    operator: op?.key ?? '',
    access_type: op?.kind ?? ('unknown' as const),
  };
  if (loc?.source === 'gps') {
    return { location_source: 'gps', lat: round2(loc.lat), lon: round2(loc.lon), accuracy_m: loc.accuracy ? Math.round(loc.accuracy) : null, ...network };
  }
  if (loc?.source === 'manual' && loc.commune) return { location_source: 'manual', commune: loc.commune.code, ...network };
  if ((net.lat && net.lon) || net.city) {
    return { location_source: 'ip', city: net.city || undefined, lat: round2(net.lat), lon: round2(net.lon), ...network };
  }
  return { location_source: 'none', ...network };
}

type Base = Omit<MeasurementPayload, keyof MeasurementPlace | 'client_id'>;

export const submitAt = (base: Base, place: MeasurementPlace) => measuresApi.submit({ ...base, ...place, client_id: clientId() });

export const submitMeasurement = (base: Base, net: Partial<ClientInfo>) => submitAt({ client_ref: uuid(), ...base }, placeOf(net));
