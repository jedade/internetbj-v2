'use client';

import {
  LoginRequest,
  LoginResponse,
  MfaChallenge,
  RegisterRequest,
  RegisterResponse,
  TokenRefreshResponse,
  User,
  ActivationRequest,
  ActivationResponse
} from '@/types/auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

class AuthService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = API_BASE_URL;
  }

  // Méthode utilitaire pour les appels API
  private async apiCall<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    
    const defaultHeaders = {
      'Content-Type': 'application/json',
    };

    const config: RequestInit = {
      ...options,
      headers: {
        ...defaultHeaders,
        ...options.headers,
      },
    };

    try {
      const response = await fetch(url, config);
      
      if (!response.ok) {
        let errorMessage = `Une erreur est survenue. Veuillez réessayer plus tard.`;
        let validationErrors: Record<string, string[]> | null = null;
        
        try {
          const errorData = await response.json();
          console.log('Erreur API reçue:', errorData);
          
          // Vérifier si c'est un format d'erreur de validation par champ (400)
          if (response.status === 400 && typeof errorData === 'object' && !errorData.message && !errorData.detail) {
            // Format: { "email": ["message"], "username": ["message"] }
            validationErrors = {};
            for (const [field, messages] of Object.entries(errorData)) {
              if (Array.isArray(messages)) {
                validationErrors[field] = messages;
              } else if (typeof messages === 'string') {
                validationErrors[field] = [messages];
              }
            }
            
            console.log('Erreurs de validation extraites:', validationErrors);
            
            // Créer un message d'erreur général à partir des erreurs de validation
            const errorMessages = Object.entries(validationErrors)
              .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(', ') : msgs}`)
              .join('; ');
            errorMessage = errorMessages || errorMessage;
          } else {
            // Format classique: message ou detail
            errorMessage = errorData.message || errorData.detail || errorMessage;
          }
        } catch {
          // Si on ne peut pas parser l'erreur JSON, on garde le message par défaut
        }
        
        // Créer une erreur personnalisée avec les informations de validation
        const error = new Error(errorMessage) as Error & { validationErrors?: Record<string, string[]> };
        if (validationErrors) {
          error.validationErrors = validationErrors;
        }
        throw error;
      }

      // Pour les réponses 204 (No Content) ou vides
      if (response.status === 204 || response.headers.get('content-length') === '0') {
        return {} as T;
      }

      return await response.json();
    } catch (error) {
      console.error('Erreur API:', error);
      throw error;
    }
  }

  // Connexion utilisateur
  async login(credentials: LoginRequest): Promise<LoginResponse | MfaChallenge> {
    return this.apiCall<LoginResponse | MfaChallenge>('/auth/jwt/create/', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  }

  // Deuxième étape : code reçu par e-mail → jetons
  async verifyMfaCode(mfaToken: string, code: string): Promise<LoginResponse> {
    return this.apiCall<LoginResponse>('/auth/jwt/verify-code/', {
      method: 'POST',
      body: JSON.stringify({ mfa_token: mfaToken, code }),
    });
  }

  // Nouveau code : le jeton de défi suffit, le mot de passe n'est jamais conservé
  async resendMfaCode(mfaToken: string): Promise<MfaChallenge> {
    return this.apiCall<MfaChallenge>('/auth/jwt/resend-code/', {
      method: 'POST',
      body: JSON.stringify({ mfa_token: mfaToken }),
    });
  }

  // Inscription utilisateur
  async register(userData: RegisterRequest): Promise<RegisterResponse> {
    return this.apiCall<RegisterResponse>('/auth/users/', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  }

  // Activation de compte
  async activateAccount(uid: string, token: string): Promise<ActivationResponse> {
    const activationData: ActivationRequest = { token, uid };
    return this.apiCall<ActivationResponse>('/auth/users/activation/', {
      method: 'POST',
      body: JSON.stringify(activationData),
    });
  }
  
  // Récupération des informations utilisateur
  async getUserInfoAPI(token: string, user_id: number): Promise<User> {
    return this.apiCall<User>(`/auth/users/${user_id}/`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
  }

  // Vérification du token
  async verifyToken(token: string): Promise<boolean> {
    try {
      await this.apiCall<object>('/auth/jwt/verify/', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      return true;
    } catch {
      return false;
    }
  }

  // Rafraîchissement du token
  async refreshToken(refreshToken: string): Promise<TokenRefreshResponse> {
    return this.apiCall<TokenRefreshResponse>('/auth/jwt/refresh/', {
      method: 'POST',
      body: JSON.stringify({ refresh: refreshToken }),
    });
  }

  // Récupération des informations utilisateur (simulée pour le moment)
  // TODO: Implémenter l'endpoint API pour récupérer les infos utilisateur
  async getUserInfo(token: string): Promise<User> {
    // Pour le moment, on simule en décodant le JWT (non sécurisé en production)
    try {
      const payload = this.decodeJWT(token);
      const user = await this.getUserInfoAPI(token, payload.user_id as number);
      return user;
    } catch {
      throw new Error('Token invalide');
    }
  }

  // Décodage basique du JWT (pour récupérer les infos utilisateur)
  private decodeJWT(token: string): Record<string, unknown> {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        window.atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch {
      throw new Error('Token invalide');
    }
  }

  // Gestion du stockage local des tokens
  storeTokens(accessToken: string, refreshToken: string): void {
    if (typeof window !== 'undefined') {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    }
  }

  getStoredTokens(): { accessToken: string | null; refreshToken: string | null } {
    if (typeof window !== 'undefined') {
      return {
        accessToken: localStorage.getItem('access_token'),
        refreshToken: localStorage.getItem('refresh_token'),
      };
    }
    return { accessToken: null, refreshToken: null };
  }

  clearStoredTokens(): void {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
    }
  }

  // Vérification si l'utilisateur est connecté
  isAuthenticated(): boolean {
    const { accessToken } = this.getStoredTokens();
    return !!accessToken;
  }
}

// Instance singleton
export const authService = new AuthService();
export default authService;
