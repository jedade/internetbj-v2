'use client';

/**
 * Historique des tests de débit, gardé dans le navigateur.
 * Un seul état partagé : un test terminé apparaît aussitôt partout (liste, statistiques, accueil).
 */
import { useSyncExternalStore } from 'react';
import type { MeasurementPlace } from '@/lib/measure-client';
import type { SpeedTestResults } from '@/lib/speedtest-net-service';
import { UUID_V4 } from '@/lib/uuid';

const STORAGE_KEY = 'speedtest_history';
const MAX_ITEMS = 50;
/** au-delà, un test jamais envoyé ne part plus : il ne décrit plus la situation actuelle */
export const MAX_SEND_AGE_MS = 7 * 24 * 3600_000;

export type SyncState = 'pending' | 'sent' | 'rejected' | 'local';

export interface SpeedTestHistoryItem {
  id: string;
  timestamp: Date;
  ping: number;
  jitter: number;
  download: number;
  upload: number | null;
  server: string;
  networkInfo: { ip: string; city: string; country: string; isp: string };
  /** position au moment du test, et non au moment de l'envoi */
  place?: MeasurementPlace;
  sync: SyncState;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Relit un élément enregistré ; null s'il est illisible. Les anciens tests restent visibles, jamais renvoyés. */
export function parseItem(raw: unknown): SpeedTestHistoryItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const at = new Date(str(o.timestamp));
  const download = num(o.download);
  if (!str(o.id) || Number.isNaN(at.getTime()) || download === null) return null;
  const net = (o.networkInfo ?? {}) as Record<string, unknown>;
  const known: SyncState[] = ['pending', 'sent', 'rejected', 'local'];
  const sync = known.includes(o.sync as SyncState) ? (o.sync as SyncState) : 'local';
  return {
    id: str(o.id),
    timestamp: at,
    ping: num(o.ping) ?? 0,
    jitter: num(o.jitter) ?? 0,
    download,
    upload: num(o.upload),
    server: str(o.server),
    networkInfo: { ip: str(net.ip), city: str(net.city), country: str(net.country), isp: str(net.isp) },
    place: o.place && typeof o.place === 'object' ? (o.place as MeasurementPlace) : undefined,
    sync: sync === 'pending' && !UUID_V4.test(str(o.id)) ? 'local' : sync,
  };
}

const EMPTY: SpeedTestHistoryItem[] = [];
let items: SpeedTestHistoryItem[] | null = null;
const listeners = new Set<() => void>();

function read(): SpeedTestHistoryItem[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(list) ? list.map(parseItem).filter((i) => i !== null) : [];
  } catch {
    return [];
  }
}

export function getHistory(): SpeedTestHistoryItem[] {
  items ??= read();
  return items;
}

function write(next: SpeedTestHistoryItem[]) {
  items = next.slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // stockage plein ou interdit : l'historique vit le temps de la page
  }
  listeners.forEach((l) => l());
}

export function saveTest(r: SpeedTestResults, place: MeasurementPlace): SpeedTestHistoryItem {
  const { ip, city, country, isp } = r.client;
  const item: SpeedTestHistoryItem = {
    id: r.testId,
    timestamp: r.timestamp,
    ping: r.ping,
    jitter: r.jitter,
    download: r.download,
    upload: r.upload,
    server: r.server,
    networkInfo: { ip, city, country, isp },
    place,
    sync: 'pending',
  };
  write([item, ...getHistory()]);
  return item;
}

export const deleteTest = (id: string) => write(getHistory().filter((i) => i.id !== id));
export const clearHistory = () => write([]);
export const setSyncState = (id: string, sync: SyncState) => write(getHistory().map((i) => (i.id === id ? { ...i, sync } : i)));

export const pendingTests = (now = Date.now()) =>
  getHistory().filter((i) => i.sync === 'pending' && i.place && now - i.timestamp.getTime() < MAX_SEND_AGE_MS);

function subscribe(listener: () => void) {
  listeners.add(listener);
  // autre onglet : on relit le stockage
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    items = null;
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useSpeedTestHistory(): SpeedTestHistoryItem[] {
  return useSyncExternalStore(subscribe, getHistory, () => EMPTY);
}

const average = (values: number[]) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null);

export function statistics(history: SpeedTestHistoryItem[]) {
  const pings = history.map((i) => i.ping).filter((p) => p > 0);
  const downloads = history.map((i) => i.download).filter((d) => d > 0);
  return {
    totalTests: history.length,
    averagePing: average(pings),
    averageDownload: average(downloads),
    bestPing: pings.length ? Math.min(...pings) : null,
    bestDownload: downloads.length ? Math.max(...downloads) : null,
  };
}
