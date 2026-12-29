'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { EmailRequestForm } from '@/components/auth/email-request-form';
import { Button, buttonClass } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/notice';
import { authFailure } from '@/contexts/auth-context';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-config';
import { authPost } from '@/lib/session';
import type { AuthErrorKey } from '@/types/auth';

/**
 * Activation d'un compte, sur un clic : les messageries qui ouvrent les liens pour les contrôler
 * n'activent ainsi rien et ne consomment pas le lien.
 */
export function AccountActivation({ uid, token }: { uid: string; token: string }) {
  const t = useTranslations('activation');
  const tErrors = useTranslations('auth.errors');
  const [state, setState] = useState<'ready' | 'busy' | 'done' | 'already'>('ready');
  const [failure, setFailure] = useState<AuthErrorKey | null>(null);

  const activate = async () => {
    setState('busy');
    setFailure(null);
    try {
      await authPost('/auth/users/activation/', { uid, token });
      setState('done');
    } catch (error) {
      // 403 : lien valable mais compte déjà actif
      if (error instanceof ApiError && error.status === 403) return setState('already');
      setState('ready');
      setFailure(authFailure(error, 'invalidLink').error);
    }
  };

  if (state === 'done' || state === 'already') {
    return (
      <>
        <p role="status">{t(state === 'done' ? 'successMessage' : 'alreadyActivated')}</p>
        <Link href="/" className={buttonClass('primary', 'w-full')}>
          {t('goToLogin')}
        </Link>
      </>
    );
  }
  if (failure === 'invalidLink') {
    return (
      <>
        <ErrorNotice>{tErrors('invalidLink')}</ErrorNotice>
        <p>{t('resendIntro')}</p>
        <EmailRequestForm path="/auth/users/resend_activation/" submitLabel={t('resend')} sentMessage={t('resent')} />
      </>
    );
  }
  return (
    <>
      <p>{t('intro')}</p>
      {failure && <ErrorNotice>{tErrors(failure)}</ErrorNotice>}
      <Button className="w-full" loading={state === 'busy'} onClick={activate}>
        {t('activate')}
      </Button>
    </>
  );
}
