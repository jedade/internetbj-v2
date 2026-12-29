'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { authFailure } from '@/contexts/auth-context';
import { emailSchema, type EmailFormData } from '@/lib/auth-schemas';
import { authPost } from '@/lib/session';
import type { AuthErrorKey } from '@/types/auth';

/**
 * Demande d'un e-mail (nouveau lien d'activation ou de mot de passe).
 * Le message est le même que le compte existe ou non : on ne révèle pas qui est inscrit.
 */
export function EmailRequestForm({ path, submitLabel, sentMessage }: { path: string; submitLabel: string; sentMessage: string }) {
  const t = useTranslations('auth');
  const tv = useTranslations('auth.validation');
  const [failure, setFailure] = useState<AuthErrorKey | null>(null);
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState } = useForm<EmailFormData>({
    resolver: zodResolver(emailSchema((k) => tv(k))),
    defaultValues: { email: '' },
  });

  const submit = handleSubmit(async (data) => {
    setFailure(null);
    try {
      await authPost(path, data);
      setSent(true);
    } catch (error) {
      const { error: key } = authFailure(error, 'unexpected');
      // refus de la demande (adresse inconnue, compte déjà actif) : même réponse que pour un envoi
      if (key === 'unexpected' && !isServerFault(error)) setSent(true);
      else setFailure(key);
    }
  });

  if (sent) return <p role="status">{sentMessage}</p>;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label={t('email')} type="email" autoComplete="email" error={formState.errors.email?.message} {...register('email')} />
      {failure && <ErrorNotice>{t(`errors.${failure}`)}</ErrorNotice>}
      <Button type="submit" loading={formState.isSubmitting} className="w-full">
        {submitLabel}
      </Button>
    </form>
  );
}

const isServerFault = (error: unknown) => !(error && typeof error === 'object' && 'status' in error && Number(error.status) < 500);
