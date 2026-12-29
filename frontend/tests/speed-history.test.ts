import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-config';
import { fakeBrowser } from './browser';

const ID = 'a3bb189e-8bf9-4c4d-9c33-1c2f6d1b7e10';
const submitAt = vi.fn();
vi.mock('@/lib/measure-client', () => ({ submitAt: (...a: unknown[]) => submitAt(...a) }));

const item = (over: Record<string, unknown> = {}) => ({
  id: ID,
  timestamp: new Date().toISOString(),
  ping: 20,
  jitter: 2,
  download: 12.5,
  upload: 4,
  server: 'Lagos',
  networkInfo: { ip: '', city: 'Cotonou', country: 'BJ', isp: 'ISP' },
  place: { location_source: 'manual', commune: 'COT' },
  sync: 'pending',
  ...over,
});
const store = (...items: unknown[]) => fakeBrowser({ speedtest_history: JSON.stringify(items) });
const history = () => import('@/lib/speed-test-history');
const sync = async () => (await import('@/lib/speedtest-sync')).syncPendingTests();

beforeEach(() => {
  vi.resetModules();
  submitAt.mockReset();
});

describe('historique des tests', () => {
  it('écarte ce qui est illisible sans perdre le reste', async () => {
    store(item(), null, 'x', item({ timestamp: 'hier' }), item({ download: 'vite' }), item({ upload: null }));
    expect((await history()).getHistory()).toHaveLength(2);
  });
  it('un stockage corrompu donne un historique vide', async () => {
    fakeBrowser({ speedtest_history: '{oups' });
    expect((await history()).getHistory()).toEqual([]);
  });
  it('un test des versions précédentes reste visible mais ne part pas', async () => {
    store(item({ id: '1733000000000', sync: undefined }), item({ id: 'pas-un-uuid' }));
    const h = await history();
    expect(h.getHistory().map((i) => i.sync)).toEqual(['local', 'local']);
    expect(h.pendingTests()).toEqual([]);
  });
  it('un test de plus de sept jours ne part plus', async () => {
    store(item({ timestamp: new Date(Date.now() - 8 * 86_400_000).toISOString() }));
    expect((await history()).pendingTests()).toEqual([]);
  });
  it('les statistiques ignorent les valeurs nulles', async () => {
    store(item({ ping: 0, download: 10 }), item({ ping: 30, download: 20 }));
    const h = await history();
    expect(h.statistics(h.getHistory())).toEqual({ totalTests: 2, averagePing: 30, averageDownload: 15, bestPing: 30, bestDownload: 20 });
    expect(h.statistics([]).averagePing).toBeNull();
  });
});

describe('envoi des tests', () => {
  it('envoie une fois, avec identifiant, date et position du test', async () => {
    store(item());
    submitAt.mockResolvedValue({});
    await Promise.all([sync(), sync()]);
    expect(submitAt).toHaveBeenCalledOnce();
    const [body, place] = submitAt.mock.calls[0];
    expect(body).toMatchObject({ client_ref: ID, download_mbps: 12.5 });
    expect(body.measured_at).toBeTruthy();
    expect(place).toMatchObject({ commune: 'COT' });
    expect((await history()).getHistory()[0].sync).toBe('sent');
  });
  it.each([0, 408, 429, 503])('garde le test pour plus tard après une erreur %i', async (status) => {
    store(item());
    submitAt.mockRejectedValue(new (await import('@/lib/api-config')).ApiError(status));
    await sync();
    expect((await history()).getHistory()[0].sync).toBe('pending');
  });
  it('n’insiste pas après un refus et passe au suivant', async () => {
    store(item(), item({ id: ID.replace('a3', 'b4') }));
    const { ApiError: Current } = await import('@/lib/api-config');
    submitAt.mockRejectedValueOnce(new Current(400)).mockResolvedValueOnce({});
    await sync();
    expect((await history()).getHistory().map((i) => i.sync)).toEqual(['rejected', 'sent']);
  });
});

it('ApiError garde le statut', () => expect(new ApiError(404).status).toBe(404));
