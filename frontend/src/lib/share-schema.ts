/** Contenu d'un partage public : débits, opérateur et ville. Jamais l'adresse IP. */
import { z } from 'zod';

// lettres, chiffres et ponctuation courante : ni balise, ni retour à la ligne, ni caractère invisible
const text = z
  .string()
  .trim()
  .max(60)
  .regex(/^[\p{L}\p{M}\p{N} .,'’&()/_+-]*$/u);
const speed = z.number().min(0).max(100_000);
const ms = z.number().min(0).max(60_000);

const fields = {
  ping: ms,
  jitter: ms,
  download: speed,
  upload: speed.nullable(),
  server: text,
  isp: text,
  city: text,
  country: z.string().regex(/^([A-Z]{2})?$/),
  timestamp: z.iso.datetime(),
};

/** Reçu du navigateur : tout champ inattendu est refusé. */
export const shareInputSchema = z.strictObject(fields);
export type ShareInput = z.infer<typeof shareInputSchema>;

const storedSchema = z.object({ ...fields, createdAt: z.iso.datetime(), expiresAt: z.iso.datetime() });
export type StoredShare = z.infer<typeof storedSchema>;

const clean = (v: unknown) =>
  typeof v === 'string'
    ? v
        .replace(/[^\p{L}\p{M}\p{N} .,'’&()/_+-]/gu, '')
        .trim()
        .slice(0, 60)
    : '';

/** Texte venu d'un service de géolocalisation, ramené au format accepté. */
export const shareText = clean;

/** Relit un partage ; ceux des versions précédentes sont convertis (l'adresse IP qu'ils contiennent est écartée). */
export function parseStoredShare(raw: unknown): StoredShare | null {
  const direct = storedSchema.safeParse(raw);
  if (direct.success) return direct.data;
  const old = raw as { results?: Record<string, unknown>; timestamp?: unknown; expiresAt?: unknown } | null;
  const r = old?.results;
  if (!r) return null;
  const client = (r.client ?? {}) as Record<string, unknown>;
  const server = (r.server ?? {}) as Record<string, unknown>;
  const country = String(client.country ?? '');
  const converted = storedSchema.safeParse({
    ping: r.ping,
    jitter: r.jitter ?? 0,
    download: r.download,
    upload: r.upload ?? null,
    server: clean(server.name),
    isp: clean(client.isp),
    city: clean(client.city),
    country: /^[A-Z]{2}$/.test(country) ? country : /^b[eé]nin$/i.test(country) ? 'BJ' : '',
    timestamp: r.timestamp,
    createdAt: old.timestamp,
    expiresAt: old.expiresAt,
  });
  return converted.success ? converted.data : null;
}
