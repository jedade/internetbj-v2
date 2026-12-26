'use client';

import { startNavigationLoader } from "@/components/ui/top-loader";
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { CheckCircle, XCircle, ArrowRight } from 'lucide-react';
import { fontClasses } from '@/lib/fonts';
import { authService } from '@/lib/auth-service';
import { useTranslations } from 'next-intl';
import { BrandSpinner } from "@/components/ui/brand-loader";

type ActivationState = 'loading' | 'success' | 'error';

export default function ActivateAccountPage() {
  const params = useParams();
  const router = useRouter();
  const t = useTranslations('activation');
  const [state, setState] = useState<ActivationState>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');

  const uid = params.uid as string;
  const token = params.token as string;

  useEffect(() => {
    // Vérifier que les paramètres sont présents
    if (!uid || !token) {
      setState('error');
      setErrorMessage(t('invalidLink'));
      return;
    }

    // Appeler l'API d'activation
    const activateAccount = async () => {
      try {
        setState('loading');
        const response = await authService.activateAccount(uid, token);
        
        // Succès
        setState('success');
        setSuccessMessage(
          response.message || 
          response.detail || 
          t('successMessage')
        );
      } catch (error) {
        // Erreur
        setState('error');
        const errorMsg = error instanceof Error 
          ? error.message 
          : t('unknownError');
        
        // Messages d'erreur spécifiques
        if (errorMsg.includes('400') || errorMsg.includes('Bad Request')) {
          setErrorMessage(t('linkExpired'));
        } else if (errorMsg.includes('404')) {
          setErrorMessage(t('linkNotFound'));
        } else if (errorMsg.includes('déjà activé') || errorMsg.includes('already activated')) {
          setErrorMessage(t('alreadyActivated'));
        } else {
          setErrorMessage(errorMsg);
        }
      }
    };

    activateAccount();
  }, [uid, token]);

  const handleGoToLogin = () => {
    startNavigationLoader();
    router.push('/');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md">
        <div className="bg-card rounded-2xl shadow-card p-8 space-y-6">
          {/* Logo */}
          <div className="flex justify-center mb-6">
            <Image
              src="/full-logo.svg"
              alt={t('logoAlt')}
              width={200}
              height={64}
              className="h-16 w-auto"
            />
          </div>

          {/* État de chargement */}
          {state === 'loading' && (
            <div className="text-center space-y-4">
              <div className="flex justify-center">
                <BrandSpinner size="lg" />
              </div>
              <h1 className={fontClasses.heading.h2}>
                {t('loading')}
              </h1>
              <p className={fontClasses.body.base + ' text-text-secondary'}>
                {t('pleaseWait')}
              </p>
            </div>
          )}

          {/* État de succès */}
          {state === 'success' && (
            <div className="text-center space-y-6">
              <div className="flex justify-center">
                <div className="w-16 h-16 bg-green-100 dark:bg-green-900/20 rounded-full flex items-center justify-center">
                  <CheckCircle className="w-10 h-10 text-green-600 dark:text-green-400" />
                </div>
              </div>
              
              <div className="space-y-3">
                <h1 className={fontClasses.heading.h2 + ' text-text-primary'}>
                  {t('success')}
                </h1>
                <p className={fontClasses.body.base + ' text-text-secondary'}>
                  {successMessage}
                </p>
              </div>

              <button
                onClick={handleGoToLogin}
                className={`${fontClasses.ui.button} w-full bg-primary hover:bg-primary-dark text-white py-3 px-6 rounded-lg transition-colors duration-200 flex items-center justify-center gap-2`}
              >
                {t('goToLogin')}
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* État d'erreur */}
          {state === 'error' && (
            <div className="text-center space-y-6">
              <div className="flex justify-center">
                <div className="w-16 h-16 bg-red-100 dark:bg-red-900/20 rounded-full flex items-center justify-center">
                  <XCircle className="w-10 h-10 text-red-600 dark:text-red-400" />
                </div>
              </div>
              
              <div className="space-y-3">
                <h1 className={fontClasses.heading.h2 + ' text-text-primary'}>
                  {t('error')}
                </h1>
                <p className={fontClasses.body.base + ' text-text-secondary'}>
                  {errorMessage}
                </p>
              </div>

              <div className="space-y-3">
                <button
                  onClick={handleGoToLogin}
                  className={`${fontClasses.ui.button} w-full bg-primary hover:bg-primary-dark text-white py-3 px-6 rounded-lg transition-colors duration-200`}
                >
                  {t('backToHome')}
                </button>
                
                <p className={fontClasses.body.small + ' text-text-secondary'}>
                  {t('supportMessage')}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

