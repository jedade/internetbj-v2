'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/auth-context';
import type { AuthErrorKey } from '@/types/auth';

/** Deuxième étape de connexion : code à 6 chiffres reçu par e-mail. */
export function MfaCodeStep({ onSuccess }: { onSuccess: () => void }) {
  const t = useTranslations('auth.mfa');
  const tErrors = useTranslations('auth.errors');
  const { mfaChallenge, verifyMfa, resendMfa, cancelMfa } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  if (!mfaChallenge) return null;

  const run = async (action: typeof resendMfa) => {
    setBusy(true);
    setError(null);
    setResent(false);
    const r = await action();
    setBusy(false);
    setCode('');
    if (!r.ok) setError(r.error);
    return r.ok;
  };

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => verifyMfa(code))) onSuccess();
      }}
      className="space-y-5"
      aria-labelledby="mfa-title"
    >
      <div className="flex items-start gap-3">
        <MailCheck className="w-8 h-8 text-primary shrink-0" aria-hidden />
        <div>
          <h2 id="mfa-title" className="font-semibold text-text-secondary">
            {t('title')}
          </h2>
          <p className="text-sm">{t('sent', { email: mfaChallenge.email_hint, minutes: Math.round(mfaChallenge.expires_in / 60) })}</p>
        </div>
      </div>
      <div>
        <label htmlFor="mfa-code" className="block text-sm font-medium mb-2">
          {t('label')}
        </label>
        <input
          id="mfa-code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          aria-describedby="mfa-status"
          className="w-full px-4 py-3 rounded-lg border border-border bg-background text-center text-2xl tracking-[0.5em] font-semibold text-text-secondary focus:outline-none focus:ring-2 focus:ring-primary"
          disabled={busy}
        />
        <p id="mfa-status" role="status" className="mt-2 text-sm">
          {error ? <span className="text-error">{tErrors(error)}</span> : resent ? t('resent') : ''}
        </p>
      </div>
      <Button type="submit" loading={busy} disabled={code.length !== 6} className="w-full">
        {t('submit')}
      </Button>
      <div className="flex justify-between text-sm">
        <button type="button" onClick={cancelMfa} className="hover:text-primary cursor-pointer">
          {t('back')}
        </button>
        <button type="button" onClick={async () => setResent(await run(resendMfa))} className="text-primary hover:underline cursor-pointer" disabled={busy}>
          {t('resend')}
        </button>
      </div>
    </form>
  );
}
