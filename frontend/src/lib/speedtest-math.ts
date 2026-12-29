/** Calculs du test de débit, séparés du réseau pour être testés. */

/** Morceau transféré : début et fin (ms), taille (octets). */
export interface Chunk {
  start: number;
  end: number;
  bytes: number;
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Gigue : écart moyen entre deux mesures de latence successives (RFC 3550, sans lissage). */
export function jitter(values: number[]): number {
  if (values.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < values.length; i++) sum += Math.abs(values[i] - values[i - 1]);
  return sum / (values.length - 1);
}

/** Mégabits par seconde (1 Mbit = 1 000 000 bits, comme les opérateurs et l'UIT). */
export function mbps(bytes: number, ms: number): number {
  return ms > 0 ? (bytes * 8) / (ms * 1000) : 0;
}

/**
 * Débit total de plusieurs transferts simultanés entre `from` et `to`.
 * Un morceau à cheval sur une borne compte au prorata du temps passé dans la fenêtre.
 */
export function windowMbps(chunks: Chunk[], from: number, to: number): number {
  let bytes = 0;
  for (const c of chunks) {
    const overlap = Math.min(c.end, to) - Math.max(c.start, from);
    if (overlap > 0) bytes += c.bytes * Math.min(1, overlap / Math.max(c.end - c.start, 1e-3));
  }
  return mbps(bytes, to - from);
}

/** Taille du morceau suivant pour qu'il dure environ `targetMs`, sans plus que quadrupler d'un coup. */
export function nextSize(size: number, ms: number, targetMs: number, max: number): number {
  const ideal = (size * targetMs) / Math.max(ms, 1);
  return Math.round(Math.min(max, Math.max(50_000, Math.min(ideal, size * 4))));
}
