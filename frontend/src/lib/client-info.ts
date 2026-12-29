/**
 * Ce que le réseau révèle de la connexion : adresse IPv4, opérateur, ville approximative.
 * Appelle icanhazip.com et ipapi.co depuis le navigateur ; gardé 5 minutes pour ne pas les solliciter à chaque page.
 * Un champ inconnu reste vide : aucune valeur inventée (une fausse ville fausserait la carte).
 */
export interface ClientInfo {
  ip: string;
  isp: string;
  org: string;
  asn: string;
  city: string;
  /** code pays à deux lettres, ex. « BJ » */
  country: string;
  lat?: number;
  lon?: number;
}

const TTL_MS = 5 * 60_000;
const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?!$)|$)){4}$/;
const EMPTY: ClientInfo = { ip: '', isp: '', org: '', asn: '', city: '', country: '' };
let cached: { at: number; data: Promise<ClientInfo> } | null = null;

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const coordinate = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v !== 0 ? v : undefined);

async function load(): Promise<ClientInfo> {
  const [ip, geo] = await Promise.all([
    fetch('https://ipv4.icanhazip.com', { signal: AbortSignal.timeout(8000), cache: 'no-store' })
      .then((r) => (r.ok ? r.text() : ''))
      .catch(() => ''),
    fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, unknown>>) : null))
      .catch(() => null),
  ]);
  const v4 = [ip.trim(), text(geo?.ip)].find((v) => IPV4.test(v)) ?? '';
  if (!geo || geo.error) return { ...EMPTY, ip: v4 };
  const country = text(geo.country_code).toUpperCase();
  return {
    ip: v4,
    isp: text(geo.isp) || text(geo.org),
    org: text(geo.org),
    asn: text(geo.asn),
    city: text(geo.city),
    country: /^[A-Z]{2}$/.test(country) ? country : '',
    lat: coordinate(geo.latitude),
    lon: coordinate(geo.longitude),
  };
}

export function getClientInfo(): Promise<ClientInfo> {
  if (!cached || Date.now() - cached.at > TTL_MS) {
    const data = load();
    cached = { at: Date.now(), data };
    // réponse incomplète : nouvel essai à la prochaine demande
    void data.then((d) => {
      if (!d.country && cached?.data === data) cached = null;
    });
  }
  return cached.data;
}

/** Nom du pays dans la langue affichée ; vide si inconnu. */
export function countryName(code: string | undefined, locale: string): string {
  if (!code || !/^[A-Z]{2}$/.test(code)) return '';
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? '';
  } catch {
    return '';
  }
}

/** « Cotonou, Bénin », sans virgule orpheline. */
export function placeLabel(city: string | undefined, country: string | undefined, locale: string): string {
  return [city, countryName(country, locale)].filter(Boolean).join(', ');
}
