'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { MfaCodeStep } from './mfa-code-step';
import { loginSchema, registerSchema, LoginFormData, RegisterFormData } from '@/lib/auth-schemas';
import { useTranslations } from 'next-intl';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'register';
}

type AuthMode = 'login' | 'register';

export default function AuthModal({ isOpen, onClose, initialMode = 'login' }: AuthModalProps) {
  const [authMode, setAuthMode] = useState<AuthMode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [generalError, setGeneralError] = useState('');
  const [registrationSuccess, setRegistrationSuccess] = useState(false);
  const t = useTranslations('auth');
  
  const { login, register, error: authError, validationErrors, isLoading: authLoading, mfaChallenge, cancelMfa } = useAuth();
  const awaitingCode = authMode === 'login' && !!mfaChallenge;

  // Form pour la connexion
  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  // Form pour l'inscription
  const registerForm = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      username: '',
      firstName: '',
      lastName: '',
      password: '',
      confirmPassword: '',
    },
  });

  // Mettre à jour le mode quand initialMode change ou quand la modal s'ouvre
  useEffect(() => {
    if (isOpen) {
      setAuthMode(initialMode);
      setGeneralError('');
      setRegistrationSuccess(false);
    }
  }, [isOpen, initialMode]);

  // Sélectionner le form actuel selon le mode
  const currentForm: any = authMode === 'login' ? loginForm : registerForm;

  // Réagir aux erreurs de validation du serveur
  useEffect(() => {
    if (validationErrors && authMode === 'register') {
      console.log('Erreurs de validation détectées:', validationErrors);
      // Définir les erreurs sur les champs correspondants
      Object.entries(validationErrors).forEach(([field, messages]) => {
        const fieldName = field === 'email' ? 'email' :
                         field === 'username' ? 'username' :
                         field === 'first_name' ? 'firstName' :
                         field === 'last_name' ? 'lastName' :
                         field === 'password' ? 'password' :
                         field === 'confirmPassword' ? 'confirmPassword' : null;
        
        if (fieldName) {
          const errorMessage = Array.isArray(messages) ? messages[0] : (typeof messages === 'string' ? messages : String(messages));
          console.log(`Définition de l'erreur pour ${fieldName}:`, errorMessage);
          registerForm.setError(fieldName as any, {
            type: 'server',
            message: errorMessage
          });
        }
      });
    }
  }, [validationErrors, authMode, registerForm]);

  if (!isOpen) return null;

  // Fonction de soumission pour la connexion
  const handleLoginSubmit = async (data: LoginFormData) => {
    setGeneralError('');
    
    try {
      const success = await login({
        username: data.username,
        password: data.password,
      });
      
      if (success) {
        onClose();
        loginForm.reset();
      } else if (authError) {
        setGeneralError(authError);
      }
    } catch (error) {
      console.error('Erreur de connexion:', error);
      setGeneralError('Une erreur inattendue s\'est produite. Veuillez réessayer.');
    }
  };

  // Fonction de soumission pour l'inscription
  const handleRegisterSubmit = async (data: RegisterFormData) => {
    setGeneralError('');
    
    try {
      const success = await register({
        email: data.email,
        username: data.username,
        password: data.password,
        first_name: data.firstName,
        last_name: data.lastName,
      });
      
      if (success) {
        // Afficher le message de succès au lieu de fermer le modal
        setRegistrationSuccess(true);
        registerForm.reset();
      } else if (authError && !validationErrors) {
        // Afficher l'erreur générale seulement s'il n'y a pas d'erreurs de validation
        setGeneralError(authError);
      }
      // Les erreurs de validation sont gérées par le useEffect ci-dessus
    } catch (error) {
      console.error('Erreur d\'inscription:', error);
      setGeneralError('Une erreur inattendue s\'est produite. Veuillez réessayer.');
    }
  };

  // Fonction pour changer de mode (connexion/inscription)
  const toggleAuthMode = () => {
    setAuthMode(authMode === 'login' ? 'register' : 'login');
    setGeneralError('');
    setRegistrationSuccess(false);
    // Réinitialiser les formulaires
    loginForm.reset();
    registerForm.reset();
  };

  // Fonction pour fermer le modal et réinitialiser l'état
  const handleClose = () => {
    cancelMfa(); // le défi en cours est abandonné à la fermeture
    setRegistrationSuccess(false);
    setGeneralError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fadeIn">
      {/* Overlay */}
      <div 
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={handleClose}
      />
      
      {/* Modal */}
      <div className="relative bg-card rounded-2xl shadow-2xl w-full max-w-6xl mx-4 overflow-y-auto md:overflow-hidden animate-slideIn max-h-[800px]">
        {/* Close button */}
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 z-10 p-2 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5 text-gray-500" />
        </button>

        <div className="flex min-h-[650px] max-h-[720px]">
            {/* Left side - Image */}
            <div className="hidden lg:flex lg:w-1/2 bg-card items-center justify-center p-2 relative overflow-hidden">
              <Image
                src="/login-picture.png"
                alt="Illustration de connexion"
                width={600}
                height={720}
                className="w-full h-full object-cover rounded-2xl"
              />
            </div>

          {/* Right side - Form */}
          <div className="w-full lg:w-1/2 p-8 lg:p-16 flex flex-col justify-center overflow-y-auto">
            {/* Logo */}
            <div className="flex items-start justify-start mt-12 md:mt-5">
            <Image
                src="/full-logo.svg"
                alt="Illustration de connexion"
                width={220}
                height={100}
                className="w-55 h-25"
            />
            </div>

            {/* Title */}
            <h1 className="text-2xl font-bold text-text-primary mb-8">
              {registrationSuccess ? t('registrationSuccess') : (authMode === 'login' ? t('login') : t('register'))}
            </h1>

            {/* Success Message */}
            {registrationSuccess ? (
              <div className="text-center space-y-6">
                <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                  <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                
                <div className="space-y-4">
                  <h2 className="text-xl font-semibold text-text-primary">
                    {t('accountCreated')}
                  </h2>
                  <p className="text-text-muted">
                    {t('verificationEmailSent')}
                  </p>
                  <p className="text-sm text-text-muted">
                    {t('onceActivated')}
                  </p>
                </div>

                <div className="flex flex-col space-y-3">
                  <button
                    onClick={() => {
                      setRegistrationSuccess(false);
                      setAuthMode('login');
                    }}
                    className="w-full bg-primary hover:bg-primary-dark text-white font-medium py-3 px-6 rounded-lg transition-colors duration-200 cursor-pointer"
                  >
                    {t('goToLogin')}
                  </button>
                  
                  <button
                    onClick={handleClose}
                    className="w-full border border-border-light hover:bg-gray-50 text-text-primary font-medium py-3 px-6 rounded-lg transition-colors duration-200 cursor-pointer"
                  >
                    {t('close')}
                  </button>
                </div>
              </div>
            ) : (
              <>
              {/* Double authentification : code reçu par e-mail */}
              {awaitingCode && (
                <MfaCodeStep
                  onSuccess={() => {
                    onClose();
                    loginForm.reset();
                  }}
                />
              )}
              {/* Form */}
            <form 
              hidden={awaitingCode}
              onSubmit={authMode === 'login' 
                ? loginForm.handleSubmit(handleLoginSubmit)
                : registerForm.handleSubmit(handleRegisterSubmit)
              } 
              className="space-y-6"
            >
              {/* Email */}
              {authMode === 'register' && (
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-text-primary dark:text-dark-text mb-2">
                    {t('email')}
                  </label>
                  <input
                    type="email"
                    id="email"
                    placeholder="example@gmail.com"
                    {...registerForm.register('email')}
                    className={`w-full px-4 py-3 rounded-lg border bg-white text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                      registerForm.formState.errors.email 
                        ? 'border-red-500 focus:ring-red-500' 
                        : 'border-border-light dark:border-gray-600 focus:ring-primary'
                    }`}
                    disabled={authLoading}
                  />
                  {registerForm.formState.errors.email && (
                    <p className="mt-1 text-sm text-red-500">{registerForm.formState.errors.email.message}</p>
                  )}
                </div>
              )}

              {/* Username */}
              <div>
                <label htmlFor="username" className="block text-sm font-medium text-text-primary mb-2">
                  {t('username')}
                </label>
                <input
                  type="text"
                  id="username"
                  placeholder="nom_utilisateur"
                  {...currentForm.register('username')}
                  className={`w-full px-4 py-3 rounded-lg border bg-white text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                    currentForm.formState.errors.username
                      ? 'border-red-500 focus:ring-red-500' 
                      : 'border-border-light dark:border-gray-600 focus:ring-primary'
                  }`}
                  disabled={authLoading}
                />
                {currentForm.formState.errors.username && (
                  <p className="mt-1 text-sm text-red-500">
                    {currentForm.formState.errors.username.message}
                  </p>
                )}
              </div>

              {/* First Name and Last Name (only for register) */}
              {authMode === 'register' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="firstName" className="block text-sm font-medium text-text-primary mb-2">
                      {t('firstName')}
                    </label>
                    <input
                      type="text"
                      id="firstName"
                      placeholder="John"
                      {...registerForm.register('firstName')}
                      className={`w-full px-4 py-3 rounded-lg border bg-white text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                        registerForm.formState.errors.firstName 
                          ? 'border-red-500 focus:ring-red-500' 
                          : 'border-border-light dark:border-gray-600 focus:ring-primary'
                      }`}
                      disabled={authLoading}
                    />
                    {registerForm.formState.errors.firstName && (
                      <p className="mt-1 text-sm text-red-500">{registerForm.formState.errors.firstName.message}</p>
                    )}
                  </div>
                  
                  <div>
                    <label htmlFor="lastName" className="block text-sm font-medium text-text-primary dark:text-dark-text mb-2">
                      {t('lastName')}
                    </label>
                    <input
                      type="text"
                      id="lastName"
                      placeholder="Doe"
                      {...registerForm.register('lastName')}
                      className={`w-full px-4 py-3 rounded-lg border bg-white text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                        registerForm.formState.errors.lastName 
                          ? 'border-red-500 focus:ring-red-500' 
                          : 'border-border-light dark:border-gray-600 focus:ring-primary'
                      }`}
                      disabled={authLoading}
                    />
                    {registerForm.formState.errors.lastName && (
                      <p className="mt-1 text-sm text-red-500">{registerForm.formState.errors.lastName.message}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Password */}
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-text-primary mb-2">
                  {t('password')}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    placeholder="••••••••••"
                    {...currentForm.register('password')}
                    className={`w-full px-4 py-3 pr-12 rounded-lg border bg-white text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                      currentForm.formState.errors.password
                        ? 'border-red-500 focus:ring-red-500' 
                        : 'border-border-light dark:border-gray-600 focus:ring-primary'
                    }`}
                    disabled={authLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {currentForm.formState.errors.password && (
                  <p className="mt-1 text-sm text-red-500">{currentForm.formState.errors.password.message}</p>
                )}
              </div>

              {/* Confirm Password (only for register) */}
              {authMode === 'register' && (
                <div>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-text-primary mb-2">
                    {t('confirmPassword')}
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      id="confirmPassword"
                      placeholder="••••••••••"
                      {...registerForm.register('confirmPassword')}
                      className={`w-full px-4 py-3 pr-12 rounded-lg border bg-white text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                        registerForm.formState.errors.confirmPassword 
                          ? 'border-red-500 focus:ring-red-500' 
                          : 'border-border-light dark:border-gray-600 focus:ring-primary'
                      }`}
                      disabled={authLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  {registerForm.formState.errors.confirmPassword && (
                    <p className="mt-1 text-sm text-red-500">{registerForm.formState.errors.confirmPassword.message}</p>
                  )}
                </div>
              )}

              {/* Error Message - Afficher seulement si pas d'erreurs de validation par champ */}
              {(generalError || (authError && !validationErrors)) && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {generalError || authError}
                  </p>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-primary hover:bg-primary-dark disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-medium py-3 px-6 rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 flex items-center justify-center cursor-pointer"
              >
                {authLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                    {t('loading')}
                  </>
                ) : (
                  authMode === 'login' ? t('submit') : t('submitRegister')
                )}
              </button>
            </form>

            {/* Toggle Auth Mode */}
            <div className="mt-6 text-center">
              <p className="text-text-muted">
                {authMode === 'login' ? t('noAccount') : t('hasAccount')}
                {' '}
                <button
                  type="button"
                  onClick={toggleAuthMode}
                  className="text-primary hover:text-primary-dark font-medium transition-colors cursor-pointer"
                >
                  {authMode === 'login' ? t('registerHere') : t('loginHere')}
                </button>
              </p>
            </div>
            </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
