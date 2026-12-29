/**
 * Session du visiteur connecté.
 *
 * - Le jeton d'accès (1 h) reste en mémoire : ni localStorage ni cookie lisible, un script injecté ne trouve rien à voler.
 * - Le jeton de rafraîchissement est un cookie HttpOnly posé par l'API, envoyé seulement à /auth/jwt/ et accepté
 *   seulement avec l'en-tête ci-dessous (un site tiers ne peut pas l'ajouter sans accord CORS).
 * - localStorage ne garde qu'un repère sans valeur (« une session existe »), pour ne pas interroger l'API
 *   à chaque visite anonyme et pour prévenir les autres onglets d'une déconnexion.
 */
import { ApiError, buildApiUrl, requestJson } from '@/lib/api-config';

const MARK = 'ibj-session';
const HEADERS = { 'X-Requested-With': 'internetbj' };

let accessToken: string | null = null;

function readMark(): string | null {
  try {
    return localStorage.getItem(MARK);
  } catch {
    return null;
  }
}
function writeMark(value: string | null) {
  try {
    if (value) localStorage.setItem(MARK, value);
    else localStorage.removeItem(MARK);
  } catch {
    // stockage interdit : la session vit le temps de la page
  }
}

/** POST vers /auth/… avec le cookie de session. */
export function authPost<T>(path: string, body: unknown = {}): Promise<T> {
  return requestJson<T>(buildApiUrl(path), {
    method: 'POST',
    credentials: 'include',
    headers: HEADERS,
    body: JSON.stringify(body),
  });
}

export function openSession(access: string) {
  accessToken = access;
  writeMark('1');
}

function forget(mark: string | null = null) {
  accessToken = null;
  writeMark(mark);
}

/** Un seul rafraîchissement à la fois, tous onglets confondus : chaque jeton ne sert qu'une fois. */
async function exclusive<T>(run: () => Promise<T>): Promise<T> {
  return 'locks' in navigator ? navigator.locks.request('ibj-refresh', run) : run();
}

let refreshing: Promise<boolean> | null = null;

/** Vrai si la session est rétablie, faux s'il n'y en a plus. Une panne réseau lève une erreur, sans déconnecter. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= exclusive(async () => {
    try {
      const { access } = await authPost<{ access: string }>('/auth/jwt/refresh/');
      // déconnexion demandée pendant l'appel : elle l'emporte
      if (readMark() !== '1') return false;
      accessToken = access;
      return true;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 400)) {
        forget();
        return false;
      }
      throw error;
    }
  }).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Au chargement : reprend la session, ou termine une déconnexion restée en attente (coupure réseau). */
export async function resumeSession(): Promise<boolean> {
  try {
    // versions précédentes : jetons gardés en clair dans le navigateur
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
  } catch {
    return false;
  }
  const mark = readMark();
  if (mark === 'logout') {
    await closeSession();
    return false;
  }
  return mark === '1' ? refreshSession() : false;
}

/** Oublie la session ici, puis la révoque sur le serveur (repris à la prochaine visite en cas de coupure). */
export async function closeSession(): Promise<void> {
  forget('logout');
  try {
    await exclusive(() => authPost('/auth/jwt/logout/'));
    if (readMark() === 'logout') writeMark(null);
  } catch {
    // le repère « logout » reste : nouvel essai au prochain chargement
  }
}

/** Prévient quand un autre onglet ferme la session. */
export function onSessionClosedElsewhere(callback: () => void): () => void {
  const listener = (e: StorageEvent) => {
    if (e.key === MARK && e.newValue !== '1') {
      accessToken = null;
      callback();
    }
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

/** GET authentifié ; un jeton expiré est renouvelé une fois. */
export async function authGet<T>(path: string): Promise<T> {
  const call = () => requestJson<T>(buildApiUrl(path), { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!accessToken && !(await refreshSession())) throw new ApiError(401);
  try {
    return await call();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || !(await refreshSession())) throw error;
    return call();
  }
}

/** Jeton invité Superset : délivré par l'API aux comptes connectés seulement. */
export async function getSupersetGuestToken(dashboardUuid: string): Promise<string> {
  const { token } = await authGet<{ token?: string }>(`/api/menu/get_token/?dashboard_uuid=${encodeURIComponent(dashboardUuid)}`);
  if (!token) throw new ApiError(502);
  return token;
}
