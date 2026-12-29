/** Types de l'authentification (API JWT + code par e-mail). */

export interface User {
  id: number;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest extends LoginRequest {
  email: string;
  first_name: string;
  last_name: string;
}

/** Réponse de /auth/jwt/create/ quand un code e-mail est demandé (double authentification). */
export interface MfaChallenge {
  mfa_required: true;
  mfa_token: string;
  email_hint: string;
  expires_in: number;
}

/** Message d'erreur : clé de « auth.errors » dans les fichiers de traduction. */
export type AuthErrorKey =
  | 'invalidCredentials'
  | 'invalidCode'
  | 'sessionExpired'
  | 'invalidLink'
  | 'tooManyAttempts'
  | 'networkError'
  | 'unexpected';

export type AuthResult =
  | { ok: true; mfa?: boolean }
  | { ok: false; error: AuthErrorKey; fields?: Record<string, string[]> | null };
