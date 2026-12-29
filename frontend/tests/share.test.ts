import { describe, expect, it } from 'vitest';
import { parseStoredShare, shareInputSchema, shareText } from '@/lib/share-schema';
import { allow, clientKey } from '@/server/rate-limit';

const now = '2026-12-26T10:00:00.000Z';
const input = { ping: 20, jitter: 1, download: 50, upload: 10, server: 'Lagos (LOS)', isp: "Côte d'Ivoire Télécom", city: 'Abomey-Calavi', country: 'BJ', timestamp: now };

describe('contenu d’un partage', () => {
  it('accepte un résultat normal, même sans débit montant', () => {
    expect(shareInputSchema.safeParse(input).success).toBe(true);
    expect(shareInputSchema.safeParse({ ...input, upload: null }).success).toBe(true);
  });
  it.each([
    ['adresse IP ajoutée', { ip: '41.0.0.1' }],
    ['balise', { isp: '<script>' }],
    ['retour à la ligne', { city: 'a\nb' }],
    ['texte trop long', { server: 'a'.repeat(61) }],
    ['débit impossible', { download: 1e9 }],
    ['valeur négative', { ping: -1 }],
    ['pays', { country: 'Bénin' }],
  ])('refuse : %s', (_, over) => expect(shareInputSchema.safeParse({ ...input, ...over }).success).toBe(false));

  it('ramène un texte extérieur au format accepté', () => {
    const cleaned = shareText('  MTN <b>Bénin</b>\n' + 'x'.repeat(100));
    expect(shareInputSchema.safeParse({ ...input, isp: cleaned }).success).toBe(true);
  });
  it('convertit un ancien partage sans son adresse IP', () => {
    const old = {
      results: { ping: 10, download: 5, upload: 2, timestamp: now, server: { name: 'Paris' }, client: { ip: '41.85.1.2', isp: 'SBIN', city: 'Cotonou', country: 'Bénin' } },
      timestamp: now,
      expiresAt: now,
    };
    const share = parseStoredShare(old);
    expect(share).toMatchObject({ isp: 'SBIN', country: 'BJ', server: 'Paris' });
    expect(JSON.stringify(share)).not.toContain('41.85');
  });
  it('illisible : null', () => {
    for (const v of [null, 'x', {}, { results: {} }]) expect(parseStoredShare(v)).toBeNull();
  });
});

describe('limite par adresse', () => {
  it('bloque au-delà du maximum puis repart à la fenêtre suivante', () => {
    expect([1, 2, 3].map(() => allow('a', 2, 1000))).toEqual([true, true, false]);
    expect(allow('a', 2, 1000 + 3600_000)).toBe(true);
  });
  it('se fie à la dernière adresse, ajoutée par le proxy', () => {
    expect(clientKey(new Headers({ 'x-forwarded-for': '1.1.1.1, 41.85.1.2' }))).toBe('41.85.1.2');
    expect(clientKey(new Headers({ 'x-forwarded-for': '2c0f:1:2:3:4:5:6:7' }))).toBe('2c0f:1:2:3');
  });
});
