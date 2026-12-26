// Types pour l'authentification basés sur l'API JWT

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

export interface LoginResponse {
  access: string;
  refresh: string;
}

/** Réponse de /auth/jwt/create/ quand un code e-mail est demandé (double authentification). */
export interface MfaChallenge {
  mfa_required: true;
  mfa_token: string;
  email_hint: string;
  expires_in: number;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
  first_name: string;
  last_name: string;
}

export interface RegisterResponse {
  id: number;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
}

export interface TokenVerifyRequest {
  token: string;
}

export interface TokenRefreshRequest {
  refresh: string;
}

export interface TokenRefreshResponse {
  access: string;
  /** rotation activée côté serveur : un nouveau jeton remplace l'ancien (désormais révoqué) */
  refresh?: string;
}

export interface ActivationRequest {
  token: string;
  uid: string;
}

export interface ActivationResponse {
  message?: string;
  detail?: string;
  success?: boolean;
}

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  validationErrors: ValidationErrors | null;
  /** Double authentification en cours : code envoyé par e-mail */
  /** jamais le mot de passe : le renvoi du code utilise le jeton de défi */
  mfaChallenge?: MfaChallenge | null;
}

export interface AuthContextType extends AuthState {
  login: (credentials: LoginRequest) => Promise<boolean>;
  register: (userData: RegisterRequest) => Promise<boolean>;
  logout: () => void;
  refreshAccessToken: () => Promise<boolean>;
  clearError: () => void;
  /** Valide le code reçu par e-mail ; true si la connexion est faite */
  verifyMfa: (code: string) => Promise<boolean>;
  /** Renvoie un nouveau code (sans redemander le mot de passe) */
  resendMfa: () => Promise<boolean>;
  cancelMfa: () => void;
}

export type AuthAction =
  | { type: 'AUTH_START' }
  | { type: 'AUTH_SUCCESS'; payload: { user: User; accessToken: string; refreshToken: string } }
  | { type: 'AUTH_SUCCESS_REGISTER' }
  | { type: 'AUTH_ERROR'; payload: string }
  | { type: 'AUTH_VALIDATION_ERROR'; payload: ValidationErrors }
  | { type: 'AUTH_LOGOUT' }
  | { type: 'MFA_REQUIRED'; payload: MfaChallenge }
  | { type: 'MFA_CANCEL' }
  | { type: 'TOKEN_REFRESH'; payload: { access: string; refresh: string } }
  | { type: 'CLEAR_ERROR' };

// Erreurs de validation par champ (format Django REST Framework)
export interface ValidationErrors {
  [field: string]: string[] | string;
}
