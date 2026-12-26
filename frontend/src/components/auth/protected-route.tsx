'use client';

import React, { ReactNode, useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import AuthModal from '@/components/auth/auth-modal';
import { Lock, User } from 'lucide-react';
import { fontClasses } from '@/lib/fonts';
import { useTranslations } from 'next-intl';
import { BrandSpinner } from "@/components/ui/brand-loader";

interface ProtectedRouteProps {
  children: ReactNode;
  fallback?: ReactNode;
  requireAuth?: boolean;
}

export function ProtectedRoute({ 
  children, 
  fallback,
  requireAuth = true 
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const t = useTranslations('protected');

  // Si l'authentification n'est pas requise, afficher le contenu
  if (!requireAuth) {
    return <>{children}</>;
  }

  // Affichage du loader pendant la vérification de l'authentification
  if (isLoading) {
    return (
      fallback || (
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center space-y-4">
            <BrandSpinner size="lg" className="mx-auto block" />
            <p className={`${fontClasses.body.base} text-text-muted`}>
              {t('verifying')}
            </p>
          </div>
        </div>
      )
    );
  }

  // Si l'utilisateur est authentifié, afficher le contenu
  if (isAuthenticated && user) {
    return <>{children}</>;
  }

  // Si l'utilisateur n'est pas authentifié, afficher l'écran de connexion
  return (
    <>
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="max-w-md w-full mx-4 text-center space-y-6">
          {/* Icône de verrouillage */}
          <div className="flex justify-center">
            <div className="bg-primary/10 dark:bg-primary/20 p-4 rounded-full">
              <Lock className="w-8 h-8 text-primary" />
            </div>
          </div>

          {/* Titre et description */}
          <div className="space-y-2">
            <h1 className={`${fontClasses.heading.h1} text-text-primary dark:text-dark-text`}>
              {t('restricted')}
            </h1>
            <p className={`${fontClasses.body.base} text-text-muted dark:text-dark-text-muted`}>
              {t('mustLogin')}
            </p>
          </div>

          {/* Bouton de connexion */}
          <div className="space-y-3">
            <button
              onClick={() => {
                setAuthModalMode('login');
                setShowAuthModal(true);
              }}
              className="w-full bg-primary hover:bg-primary-dark text-white font-medium py-3 px-6 rounded-lg transition-colors duration-200 flex items-center justify-center space-x-2 cursor-pointer"
            >
              <User className="w-5 h-5" />
              <span>{t('login')}</span>
            </button>
            
            <p className={`${fontClasses.body.small} text-text-muted dark:text-dark-text-muted`}>
              {t('noAccount')}{' '}
              <button
                onClick={() => {
                  setAuthModalMode('register');
                  setShowAuthModal(true);
                }}
                className="text-primary hover:text-primary-dark font-medium transition-colors cursor-pointer"
              >
                {t('createAccount')}
              </button>
            </p>
          </div>

          {/* Informations sur la section */}
          <div className="mt-8 p-4 bg-card dark:bg-dark-card rounded-lg border border-border-light dark:border-dark-border">
            <h3 className={`${fontClasses.heading.h6} text-text-primary dark:text-dark-text mb-2`}>
              {t('sectionAnalyses')}
            </h3>
            <p className={`${fontClasses.body.small} text-text-muted dark:text-dark-text-muted`}>
              {t('sectionDescription')}
            </p>
          </div>
        </div>
      </div>

      {/* Modal d'authentification */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        initialMode={authModalMode}
      />
    </>
  );
}

export default ProtectedRoute;
