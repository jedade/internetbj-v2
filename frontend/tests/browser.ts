import { vi } from 'vitest';

/** Le strict nécessaire du navigateur : stockage local et événements « storage ». */
export function fakeBrowser(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const listeners = new Set<(e: unknown) => void>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
  vi.stubGlobal('window', {
    addEventListener: (_: string, l: (e: unknown) => void) => listeners.add(l),
    removeEventListener: (_: string, l: (e: unknown) => void) => listeners.delete(l),
  });
  return { data, storageEvent: (key: string, newValue: string | null) => listeners.forEach((l) => l({ key, newValue })) };
}

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
