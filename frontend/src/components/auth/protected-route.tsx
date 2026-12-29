'use client';

import { useState, type ReactNode } from 'react';
import { Lock, User } from 'lucide-react';
import { useTranslations } from 'next-intl';
import AuthModal from '@/components/auth/auth-modal';
import { InlineLoader } from '@/components/ui/brand-loader';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/auth-context';

/**
 * Contenu réservé aux comptes connectés. C'est l'API qui protège les données (jeton Superset) :
 * cet écran évite seulement d'afficher une page vide.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isInitializing } = useAuth();
  const [modal, setModal] = useState<'login' | 'register' | null>(null);
  const t = useTranslations('protected');

  if (isInitializing) return <InlineLoader label={t('verifying')} height={400} />;
  if (isAuthenticated) return children;

  return (
    <div className="flex justify-center py-12">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
          <Lock className="w-8 h-8 text-primary" aria-hidden />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold text-text-secondary">{t('restricted')}</h2>
          <p>{t('mustLogin')}</p>
        </div>
        <Button className="w-full" onClick={() => setModal('login')}>
          <User className="w-5 h-5" aria-hidden />
          {t('login')}
        </Button>
        <p className="text-sm">
          {t('noAccount')}{' '}
          <button type="button" onClick={() => setModal('register')} className="text-primary hover:underline font-medium cursor-pointer">
            {t('createAccount')}
          </button>
        </p>
        <div className="p-4 bg-card rounded-lg shadow-card text-sm">
          <h3 className="font-medium text-text-secondary mb-2">{t('sectionAnalyses')}</h3>
          <p>{t('sectionDescription')}</p>
        </div>
      </div>
      <AuthModal isOpen={modal !== null} onClose={() => setModal(null)} initialMode={modal ?? 'login'} />
    </div>
  );
}
