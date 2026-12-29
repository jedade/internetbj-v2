/** Adresse de l'API et petites fonctions d'appel communes. */
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');

export function buildApiUrl(endpoint: string): string {
  return `${API_BASE_URL}${endpoint}`;
}

/** Erreur d'appel : `status` vaut 0 si le serveur n'a pas répondu (réseau, délai dépassé). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly fields: Record<string, string[]> | null = null,
  ) {
    super(status ? `HTTP ${status}` : 'network');
    this.name = 'ApiError';
  }
}

/** Erreurs par champ (format Django REST Framework), sinon null. */
function fieldErrors(body: unknown): Record<string, string[]> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body) || 'detail' in body) return null;
  const out: Record<string, string[]> = {};
  for (const [field, messages] of Object.entries(body)) {
    const list = (Array.isArray(messages) ? messages : [messages]).filter((m): m is string => typeof m === 'string');
    if (list.length) out[field] = list;
  }
  return Object.keys(out).length ? out : null;
}

/** fetch JSON avec délai maximal ; toute erreur devient une ApiError. */
export async function requestJson<T>(url: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    });
  } catch {
    throw new ApiError(0);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, response.status === 400 ? fieldErrors(body) : null);
  }
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(0);
  }
}
