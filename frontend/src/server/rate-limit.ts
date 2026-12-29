/** Limite simple en mémoire (un seul conteneur frontal). Traefik limite aussi en amont. */
import 'server-only';

const WINDOW_MS = 3600_000;
const MAX_KEYS = 10_000;
const hits = new Map<string, { n: number; until: number }>();

export function allow(key: string, max: number, now = Date.now()): boolean {
  const h = hits.get(key);
  if (h && h.until > now) {
    h.n++;
    return h.n <= max;
  }
  if (hits.size >= MAX_KEYS) {
    for (const [k, v] of hits) if (v.until <= now) hits.delete(k);
    // toujours plein : on repart de zéro plutôt que de laisser la mémoire grossir
    if (hits.size >= MAX_KEYS) hits.clear();
  }
  hits.set(key, { n: 1, until: now + WINDOW_MS });
  return true;
}

/** Adresse du visiteur : la dernière de X-Forwarded-For, seule ajoutée par notre proxy (les autres se falsifient). */
export function clientKey(headers: Headers): string {
  const ip = headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'local';
  // IPv6 : un foyer dispose d'un /64 entier
  return ip.includes(':') && !ip.startsWith('::ffff:') ? ip.split(':').slice(0, 4).join(':') : ip;
}
