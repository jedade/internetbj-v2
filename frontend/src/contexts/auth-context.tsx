'use client';

import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { AuthState, AuthContextType, AuthAction, LoginRequest, MfaChallenge, RegisterRequest, ValidationErrors } from '@/types/auth';
import { authService } from '@/lib/auth-service';

// État initial
const initialState: AuthState = {
  user: null,
  accessToken: null,
  refreshToken: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,
  validationErrors: null,
};

// Reducer pour gérer les actions d'authentification
function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'AUTH_START':
      return {
        ...state,
        isLoading: true,
        error: null,
        validationErrors: null,
      };
    
    case 'AUTH_SUCCESS':
      return {
        ...state,
        user: action.payload.user,
        accessToken: action.payload.accessToken,
        refreshToken: action.payload.refreshToken,
        isAuthenticated: true,
        isLoading: false,
        error: null,
        validationErrors: null,
      };
    
    case 'AUTH_SUCCESS_REGISTER':
      return {
        ...state,
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
        validationErrors: null,
      };
    
    case 'AUTH_ERROR':
      return {
        ...state,
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
        isLoading: false,
        error: action.payload,
        validationErrors: null,
      };
    
    case 'AUTH_VALIDATION_ERROR':
      return {
        ...state,
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
        validationErrors: action.payload,
      };
    
    case 'AUTH_LOGOUT':
      return {
        ...state,
        mfaChallenge: null,
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
        validationErrors: null,
      };
    
    case 'MFA_REQUIRED':
      return { ...state, isLoading: false, error: null, mfaChallenge: action.payload };

    case 'MFA_CANCEL':
      return { ...state, isLoading: false, mfaChallenge: null };

    case 'TOKEN_REFRESH':
      return {
        ...state,
        accessToken: action.payload.access,
        refreshToken: action.payload.refresh,
        error: null,
        validationErrors: null,
      };
    
    case 'CLEAR_ERROR':
      return {
        ...state,
        error: null,
        validationErrors: null,
      };
    
    default:
      return state;
  }
}

// Création du contexte
const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Provider du contexte d'authentification
interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // Fonction de connexion
  const login = async (credentials: LoginRequest): Promise<boolean> => {
    dispatch({ type: 'AUTH_START' });
    
    try {
      const response = await authService.login(credentials);

      // Double authentification : le serveur a envoyé un code par e-mail
      if ('mfa_required' in response && response.mfa_required) {
        dispatch({ type: 'MFA_REQUIRED', payload: response as MfaChallenge });
        return false;
      }
      const loginResponse = response as { access: string; refresh: string };

      // Stocker les tokens
      authService.storeTokens(loginResponse.access, loginResponse.refresh);
      
      // Récupérer les informations utilisateur
      const user = await authService.getUserInfo(loginResponse.access);
      
      dispatch({
        type: 'AUTH_SUCCESS',
        payload: {
          user,
          accessToken: loginResponse.access,
          refreshToken: loginResponse.refresh,
        },
      });
      
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Erreur de connexion';
      dispatch({ type: 'AUTH_ERROR', payload: errorMessage });
      return false;
    }
  };

  // Deuxième étape : code reçu par e-mail
  const verifyMfa = async (code: string): Promise<boolean> => {
    if (!state.mfaChallenge) return false;
    dispatch({ type: 'AUTH_START' });
    try {
      const tokens = await authService.verifyMfaCode(state.mfaChallenge.mfa_token, code);
      authService.storeTokens(tokens.access, tokens.refresh);
      const user = await authService.getUserInfo(tokens.access);
      dispatch({ type: 'MFA_CANCEL' });
      dispatch({ type: 'AUTH_SUCCESS', payload: { user, accessToken: tokens.access, refreshToken: tokens.refresh } });
      return true;
    } catch (error) {
      // le défi reste ouvert (l'état est conservé) : la personne peut corriger le code
      dispatch({ type: 'AUTH_ERROR', payload: error instanceof Error ? error.message : 'Code incorrect ou expiré.' });
      return false;
    }
  };

  const resendMfa = async (): Promise<boolean> => {
    if (!state.mfaChallenge) return false;
    dispatch({ type: 'AUTH_START' });
    try {
      const challenge = await authService.resendMfaCode(state.mfaChallenge.mfa_token);
      dispatch({ type: 'MFA_REQUIRED', payload: challenge });
      return true;
    } catch (error) {
      // défi expiré : retour au formulaire de connexion
      dispatch({ type: 'MFA_CANCEL' });
      dispatch({ type: 'AUTH_ERROR', payload: error instanceof Error ? error.message : 'Session de connexion expirée.' });
      return false;
    }
  };
  const cancelMfa = () => dispatch({ type: 'MFA_CANCEL' });

  // Fonction d'inscription
  const register = async (userData: RegisterRequest): Promise<boolean> => {
    dispatch({ type: 'AUTH_START' });
    
    try {
      await authService.register(userData);
      
      // Inscription réussie - pas de connexion automatique
      // L'utilisateur doit vérifier son email avant de pouvoir se connecter
      dispatch({ type: 'AUTH_SUCCESS_REGISTER' });
      
      return true;
    } catch (error) {
      console.log('Erreur dans register:', error);
      
      // Vérifier si c'est une erreur de validation par champ
      if (error instanceof Error && 'validationErrors' in error && error.validationErrors) {
        const validationErrors = error.validationErrors as ValidationErrors;
        console.log('Dispatching AUTH_VALIDATION_ERROR avec:', validationErrors);
        dispatch({ type: 'AUTH_VALIDATION_ERROR', payload: validationErrors });
      } else {
        const errorMessage = error instanceof Error ? error.message : 'Erreur d\'inscription';
        console.log('Dispatching AUTH_ERROR avec:', errorMessage);
        dispatch({ type: 'AUTH_ERROR', payload: errorMessage });
      }
      
      return false;
    }
  };

  // Fonction de déconnexion
  const logout = (): void => {
    authService.clearStoredTokens();
    dispatch({ type: 'AUTH_LOGOUT' });
  };

  // Fonction de rafraîchissement du token
  const refreshAccessToken = async (): Promise<boolean> => {
    if (!state.refreshToken) {
      logout();
      return false;
    }
    
    try {
      const refreshResponse = await authService.refreshToken(state.refreshToken);
      const refresh = refreshResponse.refresh ?? state.refreshToken;
      authService.storeTokens(refreshResponse.access, refresh);
      dispatch({ type: 'TOKEN_REFRESH', payload: { access: refreshResponse.access, refresh } });
      return true;
    } catch {
      logout();
      return false;
    }
  };

  // Fonction pour effacer les erreurs
  const clearError = (): void => {
    dispatch({ type: 'CLEAR_ERROR' });
  };

  // Vérification de l'authentification au chargement de l'application
  useEffect(() => {
    const initializeAuth = async () => {
      const { accessToken, refreshToken } = authService.getStoredTokens();
      
      if (!accessToken || !refreshToken) {
        dispatch({ type: 'AUTH_LOGOUT' });
        return;
      }
      
      // Vérifier si le token est encore valide
      const isValid = await authService.verifyToken(accessToken);
      
      if (isValid) {
        try {
          const user = await authService.getUserInfo(accessToken);
          dispatch({
            type: 'AUTH_SUCCESS',
            payload: {
              user,
              accessToken,
              refreshToken,
            },
          });
        } catch {
          // Si on ne peut pas récupérer les infos utilisateur, on essaie de rafraîchir le token
          try {
            const refreshResponse = await authService.refreshToken(refreshToken);
            authService.storeTokens(refreshResponse.access, refreshResponse.refresh ?? refreshToken);
            const user = await authService.getUserInfo(refreshResponse.access);
            dispatch({
              type: 'AUTH_SUCCESS',
              payload: {
                user,
                accessToken: refreshResponse.access,
                refreshToken: refreshResponse.refresh ?? refreshToken,
              },
            });
          } catch {
            logout();
          }
        }
      } else {
        // Token invalide, essayer de le rafraîchir
        try {
          const refreshResponse = await authService.refreshToken(refreshToken);
          authService.storeTokens(refreshResponse.access, refreshResponse.refresh ?? refreshToken);
          const user = await authService.getUserInfo(refreshResponse.access);
          dispatch({
            type: 'AUTH_SUCCESS',
            payload: {
              user,
              accessToken: refreshResponse.access,
              refreshToken: refreshResponse.refresh ?? refreshToken,
            },
          });
        } catch {
          logout();
        }
      }
    };

    initializeAuth();
  }, []);

  const contextValue: AuthContextType = {
    ...state,
    login,
    register,
    logout,
    refreshAccessToken,
    clearError,
    verifyMfa,
    resendMfa,
    cancelMfa,
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

// Hook pour utiliser le contexte d'authentification
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth doit être utilisé dans un AuthProvider');
  }
  return context;
}

export default AuthContext;
