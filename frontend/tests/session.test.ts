import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser, json } from './browser';

const fetchMock = vi.fn<typeof fetch>();
let browser: ReturnType<typeof fakeBrowser>;
const load = () => import('@/lib/session');
const calls = () => fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname);

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  browser = fakeBrowser();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('navigator', {});
});

describe('session', () => {
  it("n'appelle pas l'API pour un visiteur anonyme et efface les anciens jetons", async () => {
    browser.data.set('access_token', 'a').set('refresh_token', 'r');
    expect(await (await load()).resumeSession()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect([...browser.data.keys()]).toEqual([]);
  });

  it("ne garde jamais le jeton d'accès dans le stockage du navigateur", async () => {
    (await load()).openSession('jeton-secret');
    expect([...browser.data.values()].join()).not.toContain('jeton-secret');
  });

  it('un seul rafraîchissement pour deux appels simultanés, avec cookie et en-tête', async () => {
    browser.data.set('ibj-session', '1');
    fetchMock.mockImplementation(async (url) => (String(url).includes('refresh') ? json({ access: 'neuf' }) : json({ ok: 1 })));
    const s = await load();
    await Promise.all([s.authGet('/api/a/'), s.authGet('/api/b/')]);
    expect(calls().filter((p) => p.includes('refresh'))).toHaveLength(1);
    const init = fetchMock.mock.calls[0][1]!;
    expect(init.credentials).toBe('include');
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('internetbj');
  });

  it("renouvelle une fois un jeton expiré puis rejoue l'appel", async () => {
    const s = await load();
    s.openSession('vieux');
    fetchMock.mockImplementation(async (url, init) => {
      if (String(url).includes('refresh')) return json({ access: 'neuf' });
      return new Headers(init!.headers).get('Authorization') === 'Bearer neuf' ? json({ ok: 1 }) : json({}, 401);
    });
    expect(await s.authGet('/api/a/')).toEqual({ ok: 1 });
    expect(calls()).toHaveLength(3);
  });

  it('une coupure réseau ne déconnecte pas ; un refus du serveur si', async () => {
    browser.data.set('ibj-session', '1');
    const s = await load();
    fetchMock.mockRejectedValueOnce(new TypeError('réseau'));
    await expect(s.refreshSession()).rejects.toMatchObject({ status: 0 });
    expect(browser.data.get('ibj-session')).toBe('1');
    fetchMock.mockResolvedValueOnce(json({}, 401));
    expect(await s.refreshSession()).toBe(false);
    expect(browser.data.has('ibj-session')).toBe(false);
  });

  it('une déconnexion hors ligne est terminée à la visite suivante', async () => {
    const s = await load();
    s.openSession('a');
    fetchMock.mockRejectedValueOnce(new TypeError('réseau'));
    await s.closeSession();
    expect(browser.data.get('ibj-session')).toBe('logout');
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await s.resumeSession()).toBe(false);
    expect(calls()).toEqual(['/auth/jwt/logout/', '/auth/jwt/logout/']);
    expect(browser.data.has('ibj-session')).toBe(false);
  });

  it('une déconnexion pendant un rafraîchissement l’emporte', async () => {
    browser.data.set('ibj-session', '1');
    const s = await load();
    let answer!: (r: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const refresh = s.refreshSession();
    await Promise.resolve();
    await s.closeSession();
    answer(json({ access: 'tardif' }));
    expect(await refresh).toBe(false);
  });

  it('suit la fermeture de session d’un autre onglet', async () => {
    const closed = vi.fn();
    const stop = (await load()).onSessionClosedElsewhere(closed);
    browser.storageEvent('ibj-session', '1');
    browser.storageEvent('autre', null);
    expect(closed).not.toHaveBeenCalled();
    browser.storageEvent('ibj-session', null);
    expect(closed).toHaveBeenCalledOnce();
    stop();
  });
});
