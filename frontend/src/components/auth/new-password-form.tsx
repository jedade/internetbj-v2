'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { Button, buttonClass } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { authFailure } from '@/contexts/auth-context';
import { Link } from '@/i18n/routing';
import { newPasswordSchema, type NewPasswordFormData } from '@/lib/auth-schemas';
import { authPost } from '@/lib/session';
import type { AuthErrorKey } from '@/types/auth';

/** Choix d'un nouveau mot de passe depuis le lien reçu par e-mail. */
export function NewPasswordForm({ uid, token }: { uid: string; token: string }) {
  const t = useTranslations('passwordReset');
  const tAuth = useTranslations('auth');
  const tv = useTranslations('auth.validation');
  const locale = useLocale();
  const [failure, setFailure] = useState<AuthErrorKey | null>(null);
  const [done, setDone] = useState(false);
  const { register, handleSubmit, setError, formState } = useForm<NewPasswordFormData>({
    resolver: zodResolver(newPasswordSchema((k) => tv(k))),
    defaultValues: { password: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async ({ password }) => {
    setFailure(null);
    try {
      await authPost('/auth/users/reset_password_confirm/', { uid, token, new_password: password });
      setDone(true);
    } catch (error) {
      const r = authFailure(error, 'invalidLink');
      const refused = r.fields?.new_password;
      if (refused) setError('password', { message: locale === 'fr' ? refused.join(' ') : tv('refused') });
      else setFailure(r.error);
    }
  });

  if (done) {
    return (
      <>
        <p role="status">{t('changed')}</p>
        <Link href="/" className={buttonClass('primary', 'w-full')}>
          {t('backToHome')}
        </Link>
      </>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label={t('newPassword')} type="password" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
      <TextField label={tAuth('confirmPassword')} type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
      {failure && <ErrorNotice>{tAuth(`errors.${failure}`)}</ErrorNotice>}
      {failure === 'invalidLink' && (
        <p className="text-sm">
          <Link href="/password-reset" className="text-primary hover:underline">
            {t('askAgain')}
          </Link>
        </p>
      )}
      <Button type="submit" loading={isSubmitting} className="w-full">
        {t('save')}
      </Button>
    </form>
  );
}
