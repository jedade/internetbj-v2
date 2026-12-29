import { describe, expect, it } from 'vitest';
import { jitter, mbps, median, nextSize, windowMbps } from '@/lib/speedtest-math';

describe('calculs du test de débit', () => {
  it('médiane', () => {
    expect(median([])).toBe(0);
    expect(median([30, 10, 20])).toBe(20);
    expect(median([40, 10, 20, 30])).toBe(25);
  });
  it('gigue : écart moyen entre mesures successives', () => {
    expect(jitter([10])).toBe(0);
    expect(jitter([10, 20, 10])).toBe(10);
    expect(jitter([15, 15, 15])).toBe(0);
  });
  it('1 Mo en 1 s = 8 Mbit/s', () => {
    expect(mbps(1_000_000, 1000)).toBe(8);
    expect(mbps(1, 0)).toBe(0);
  });
  it('additionne les flux simultanés', () => {
    const c = { start: 0, end: 1000, bytes: 1_000_000 };
    expect(windowMbps([c, c, c, c], 0, 1000)).toBeCloseTo(32);
  });
  it('compte un morceau à cheval au prorata et ignore ce qui est hors fenêtre', () => {
    expect(windowMbps([{ start: 0, end: 2000, bytes: 2_000_000 }], 1000, 2000)).toBeCloseTo(8);
    expect(windowMbps([{ start: 0, end: 900, bytes: 5_000_000 }], 1000, 2000)).toBe(0);
  });
  it('taille suivante : bornée, et au plus quadruplée', () => {
    expect(nextSize(100_000, 10, 1000, 25_000_000)).toBe(400_000);
    expect(nextSize(20_000_000, 100, 1000, 25_000_000)).toBe(25_000_000);
    expect(nextSize(100_000, 60_000, 1000, 25_000_000)).toBe(50_000);
  });
});
