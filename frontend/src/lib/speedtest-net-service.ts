'use client';

/**
 * Test de débit : latence, descendant puis montant, vers le point de présence Cloudflare le plus proche.
 *
 * - Plusieurs transferts simultanés pendant une durée fixe : un seul flux n'atteint pas le débit d'une bonne connexion.
 * - Le démarrage (montée en régime de TCP) est écarté du calcul.
 * - Même serveur pour la latence et les deux sens.
 * - Un test sans débit descendant est un échec : rien n'est affiché comme résultat, gardé ni envoyé.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getClientInfo, type ClientInfo } from '@/lib/client-info';
import { type Chunk, jitter, median, nextSize, windowMbps } from '@/lib/speedtest-math';
import { uuid } from '@/lib/uuid';

const HOST = 'https://speed.cloudflare.com';
const PING_SAMPLES = 12;
const WARMUP_MS = 1500;
const DOWN = { streams: 4, durationMs: 8000, first: 500_000, max: 25_000_000, budget: 150_000_000 };
const UP = { streams: 3, durationMs: 7000, first: 100_000, max: 5_000_000, budget: 60_000_000 };
// un morceau montant commencé avant la fin peut encore se terminer
const UP_GRACE_MS = 3000;

export type SpeedPhase = 'idle' | 'ping' | 'download' | 'upload' | 'complete' | 'error';
export type SpeedError = 'offline' | 'failed';

export interface SpeedTestResults {
  /** identifiant du test : renvoyé deux fois à l'API, il ne compte qu'une fois */
  testId: string;
  timestamp: Date;
  ping: number;
  jitter: number;
  /** Mbit/s */
  download: number;
  /** Mbit/s ; null si l'envoi n'a pas pu être mesuré */
  upload: number | null;
  server: string;
  client: ClientInfo;
}

export interface SpeedTestProgress {
  phase: SpeedPhase;
  /** 0 à 100, tout le test */
  progress: number;
  ping?: number;
  jitter?: number;
}

type Report = (p: SpeedTestProgress, speed?: number) => void;

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
const url = (path: string) => `${HOST}${path}${path.includes('?') ? '&' : '?'}r=${Math.random().toString(36).slice(2)}`;

/** Latence d'un échange : attente du premier octet si le navigateur la donne, sinon durée totale. */
async function pingOnce(signal: AbortSignal): Promise<{ ms: number; headers: Headers }> {
  const target = url('/__down?bytes=0');
  const t0 = performance.now();
  const r = await fetch(target, { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]) });
  const total = performance.now() - t0;
  await r.arrayBuffer();
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const entry = performance.getEntriesByName(target).at(-1) as PerformanceResourceTiming | undefined;
  performance.clearResourceTimings();
  const wait = entry && entry.requestStart > 0 ? entry.responseStart - entry.requestStart : 0;
  // temps passé dans le serveur, annoncé par Cloudflare : à retirer de la latence réseau
  const server = (r.headers.get('server-timing') ?? '').matchAll(/cfSpeed\w+;dur=([\d.]+)/g);
  const busy = Array.from(server).reduce((s, m) => s + Number(m[1]), 0);
  const ms = wait > 0 ? wait : total;
  return { ms: ms - busy > 1 ? ms - busy : ms, headers: r.headers };
}

async function measureLatency(signal: AbortSignal, report: Report) {
  const samples: number[] = [];
  let headers: Headers | null = null;
  // premier échange : ouverture de la connexion, non compté
  headers = (await pingOnce(signal)).headers;
  for (let i = 0; i < PING_SAMPLES; i++) {
    try {
      samples.push((await pingOnce(signal)).ms);
    } catch (error) {
      if (signal.aborted) throw error;
    }
    report({ phase: 'ping', progress: 2 + (i / PING_SAMPLES) * 8 });
  }
  if (samples.length < 3) throw new Error('latence');
  return { ping: Math.max(1, Math.round(median(samples))), jitter: round(jitter(samples), 1), headers };
}

/** Affiche le débit des deux dernières secondes pendant la mesure. */
function liveSpeed(chunks: Chunk[], start: number) {
  const now = performance.now();
  return windowMbps(chunks, Math.max(start, now - 2000), now);
}

async function measureDownload(signal: AbortSignal, report: (share: number, speed: number) => void): Promise<number> {
  const stop = new AbortController();
  const both = AbortSignal.any([signal, stop.signal]);
  const start = performance.now();
  const chunks: Chunk[] = [];
  let received = 0;
  let failures = 0;

  const stream = async () => {
    let size = DOWN.first;
    while (!both.aborted && failures < 6) {
      const t0 = performance.now();
      try {
        const r = await fetch(url(`/__down?bytes=${size}`), { cache: 'no-store', signal: both });
        if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
        const reader = r.body.getReader();
        let last = performance.now();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const now = performance.now();
          chunks.push({ start: last, end: now, bytes: value.byteLength });
          received += value.byteLength;
          last = now;
        }
        size = nextSize(size, performance.now() - t0, 1500, DOWN.max);
      } catch {
        if (both.aborted) return;
        failures++;
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  };

  const timer = setInterval(() => {
    const elapsed = performance.now() - start;
    report(Math.min(1, elapsed / DOWN.durationMs), liveSpeed(chunks, start));
    if (elapsed >= DOWN.durationMs || received >= DOWN.budget) stop.abort();
  }, 100);
  try {
    await Promise.all(Array.from({ length: DOWN.streams }, stream));
  } finally {
    clearInterval(timer);
    stop.abort();
  }
  signal.throwIfAborted();
  const end = chunks.at(-1)?.end ?? start;
  // connexion très rapide : le volume maximal est atteint avant la fin de la montée en régime
  const from = end - start > 2 * WARMUP_MS ? start + WARMUP_MS : start;
  return windowMbps(chunks, from, end);
}

async function measureUpload(signal: AbortSignal, report: (share: number, speed: number) => void): Promise<number | null> {
  const start = performance.now();
  const deadline = start + UP.durationMs;
  const hard = AbortSignal.any([signal, AbortSignal.timeout(UP.durationMs + UP_GRACE_MS)]);
  // données aléatoires : un réseau qui compresse ne peut pas embellir le résultat
  const pool = new Uint8Array(UP.max);
  for (let i = 0; i < pool.length; i += 65536) crypto.getRandomValues(pool.subarray(i, Math.min(i + 65536, pool.length)));
  const chunks: Chunk[] = [];
  let sent = 0;
  let failures = 0;

  const stream = async () => {
    let size = UP.first;
    while (performance.now() < deadline && sent < UP.budget && failures < 6 && !hard.aborted) {
      const t0 = performance.now();
      try {
        const r = await fetch(url('/__up'), { method: 'POST', body: new Blob([pool.subarray(0, size)]), signal: hard });
        await r.arrayBuffer();
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const end = performance.now();
        chunks.push({ start: t0, end, bytes: size });
        sent += size;
        size = nextSize(size, end - t0, 700, UP.max);
      } catch {
        if (hard.aborted) return;
        failures++;
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  };

  const timer = setInterval(() => report(Math.min(1, (performance.now() - start) / UP.durationMs), liveSpeed(chunks, start)), 150);
  try {
    await Promise.all(Array.from({ length: UP.streams }, stream));
  } finally {
    clearInterval(timer);
  }
  signal.throwIfAborted();
  if (!chunks.length) return null;
  const end = Math.min(deadline, Math.max(...chunks.map((c) => c.end)));
  const from = end - start > 2 * WARMUP_MS ? start + WARMUP_MS : start;
  return windowMbps(chunks, from, end) || null;
}

export async function runSpeedTest(signal: AbortSignal, report: Report): Promise<SpeedTestResults> {
  report({ phase: 'ping', progress: 1 });
  const info = getClientInfo();
  const { ping, jitter: jit, headers } = await measureLatency(signal, report);
  const measured = { ping, jitter: jit };

  const download = await measureDownload(signal, (share, speed) => report({ phase: 'download', progress: 10 + share * 45, ...measured }, speed));
  if (!(download > 0)) throw new Error('descendant');

  report({ phase: 'upload', progress: 55, ...measured }, 0);
  const upload = await measureUpload(signal, (share, speed) => report({ phase: 'upload', progress: 55 + share * 44, ...measured }, speed));

  const client = { ...(await info) };
  signal.throwIfAborted();
  // le serveur de test voit aussi le pays : utile si la géolocalisation n'a pas répondu
  const country = (headers.get('cf-meta-country') ?? '').toUpperCase();
  if (!client.country && /^[A-Z]{2}$/.test(country)) client.country = country;
  const colo = headers.get('cf-meta-colo') ?? '';

  return {
    testId: uuid(),
    timestamp: new Date(),
    ...measured,
    download: round(download, 2),
    upload: upload === null ? null : round(upload, 2),
    server: /^[A-Z]{3}$/.test(colo) ? `Cloudflare ${colo}` : 'Cloudflare',
    client,
  };
}

const IDLE: SpeedTestProgress = { phase: 'idle', progress: 0 };

/** État du test pour l'interface. `onResult` n'est appelé qu'une fois par test réussi. */
export function useSpeedTestNet(onResult: (r: SpeedTestResults) => void) {
  const [progress, setProgress] = useState(IDLE);
  const [currentSpeed, setCurrentSpeed] = useState(0);
  const [results, setResults] = useState<SpeedTestResults | null>(null);
  const [error, setError] = useState<SpeedError | null>(null);
  const controller = useRef<AbortController | null>(null);

  // page quittée : le test s'arrête, il ne consomme plus de données
  useEffect(() => () => controller.current?.abort(), []);

  const reset = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setProgress(IDLE);
    setCurrentSpeed(0);
    setResults(null);
    setError(null);
  }, []);

  const start = useCallback(async () => {
    reset();
    const mine = new AbortController();
    controller.current = mine;
    const current = () => controller.current === mine && !mine.signal.aborted;
    try {
      const r = await runSpeedTest(mine.signal, (p, speed = 0) => {
        if (!current()) return;
        setProgress(p);
        setCurrentSpeed(speed);
      });
      if (!current()) return;
      setResults(r);
      setProgress({ phase: 'complete', progress: 100, ping: r.ping, jitter: r.jitter });
      onResult(r);
    } catch {
      if (!current()) return;
      setError(navigator.onLine ? 'failed' : 'offline');
      setProgress({ phase: 'error', progress: 0 });
    } finally {
      if (controller.current === mine) controller.current = null;
    }
  }, [onResult, reset]);

  const isRunning = progress.phase === 'ping' || progress.phase === 'download' || progress.phase === 'upload';
  return { isRunning, progress, results, error, currentSpeed, start, reset };
}
