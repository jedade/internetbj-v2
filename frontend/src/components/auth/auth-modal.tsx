'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { MfaCodeStep } from '@/components/auth/mfa-code-step';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ErrorNotice } from '@/components/ui/notice';
import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/contexts/auth-context';
import { Link } from '@/i18n/routing';
import { loginSchema, registerSchema, type LoginFormData, type RegisterFormData } from '@/lib/auth-schemas';
import type { AuthErrorKey } from '@/types/auth';

type AuthMode = 'login' | 'register';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: AuthMode;
}

export default function AuthModal({ isOpen, onClose, initialMode = 'login' }: AuthModalProps) {
  const t = useTranslations('auth');
  const { cancelMfa } = useAuth();
  const close = () => {
    cancelMfa(); // le code demandé est abandonné à la fermeture
    onClose();
  };
  return (
    <Dialog open={isOpen} onClose={close} label={t('dialog')} className="max-w-5xl">
      <AuthPanel initialMode={initialMode} onClose={close} />
    </Dialog>
  );
}

function AuthPanel({ initialMode, onClose }: { initialMode: AuthMode; onClose: () => void }) {
  const t = useTranslations('auth');
  const { mfaChallenge } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [registered, setRegistered] = useState(false);

  const body = registered ? (
    <div className="text-center space-y-6">
      <CheckCircle2 className="w-14 h-14 mx-auto text-green-600" aria-hidden />
      <div className="space-y-3">
        <h2 className="text-xl font-semibold text-text-secondary">{t('accountCreated')}</h2>
        <p>{t('verificationEmailSent')}</p>
        <p className="text-sm">{t('onceActivated')}</p>
      </div>
      <Button
        className="w-full"
        onClick={() => {
          setRegistered(false);
          setMode('login');
        }}
      >
        {t('goToLogin')}
      </Button>
    </div>
  ) : mfaChallenge ? (
    <MfaCodeStep onSuccess={onClose} />
  ) : (
    <>
      <h2 className="text-2xl font-bold text-text-secondary mb-6">{t(mode)}</h2>
      {mode === 'login' ? <LoginForm onDone={onClose} /> : <RegisterForm onDone={() => setRegistered(true)} />}
      <p className="mt-6 text-center">
        {t(mode === 'login' ? 'noAccount' : 'hasAccount')}{' '}
        <button
          type="button"
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          className="text-primary hover:underline font-medium cursor-pointer"
        >
          {t(mode === 'login' ? 'registerHere' : 'loginHere')}
        </button>
      </p>
    </>
  );

  return (
    <div className="flex lg:min-h-[640px]">
      <div className="hidden lg:block lg:w-1/2 p-2 relative">
        <Image src="/login-picture.png" alt="" fill sizes="(min-width: 1024px) 32rem, 0px" className="object-cover rounded-2xl p-2" />
      </div>
      <div className="w-full lg:w-1/2 p-6 sm:p-10 flex flex-col justify-center">
        <Image src="/full-logo.svg" alt="Internet.bj" width={176} height={80} unoptimized className="w-44 h-20 mb-4" />
        {body}
      </div>
    </div>
  );
}

function LoginForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations('auth');
  const tv = useTranslations('auth.validation');
  const { login } = useAuth();
  const [failure, setFailure] = useState<AuthErrorKey | null>(null);
  const { register, handleSubmit, formState, resetField } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema((k) => tv(k))),
    defaultValues: { username: '', password: '' },
  });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async (data) => {
    setFailure(null);
    const r = await login(data);
    if (!r.ok) {
      setFailure(r.error);
      resetField('password');
    } else if (!r.mfa) onDone();
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <TextField label={t('username')} autoComplete="username" autoCapitalize="none" error={errors.username?.message} {...register('username')} />
      <TextField label={t('password')} type="password" autoComplete="current-password" error={errors.password?.message} {...register('password')} />
      <p className="text-right text-sm">
        <Link href="/password-reset" onClick={onDone} className="text-primary hover:underline">
          {t('forgotPassword')}
        </Link>
      </p>
      {failure && <ErrorNotice>{t(`errors.${failure}`)}</ErrorNotice>}
      <Button type="submit" loading={isSubmitting} className="w-full">
        {t('submit')}
      </Button>
    </form>
  );
}

// nom du champ de l'API → champ du formulaire
const FIELDS: Record<string, keyof RegisterFormData> = {
  email: 'email',
  username: 'username',
  first_name: 'firstName',
  last_name: 'lastName',
  password: 'password',
};

function RegisterForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations('auth');
  const tv = useTranslations('auth.validation');
  const locale = useLocale();
  const { register: createAccount } = useAuth();
  const [failure, setFailure] = useState<AuthErrorKey | null>(null);
  const { register, handleSubmit, setError, formState } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema((k) => tv(k))),
    defaultValues: { email: '', username: '', firstName: '', lastName: '', password: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async (d) => {
    setFailure(null);
    const r = await createAccount({ email: d.email, username: d.username, password: d.password, first_name: d.firstName, last_name: d.lastName });
    if (r.ok) return onDone();
    let shown = false;
    for (const [field, messages] of Object.entries(r.fields ?? {})) {
      const name = FIELDS[field];
      if (!name) continue;
      // l'API répond en français
      setError(name, { message: locale === 'fr' ? messages.join(' ') : tv('refused') });
      shown = true;
    }
    if (!shown) setFailure(r.error);
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label={t('email')} type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
      <TextField label={t('username')} autoComplete="username" autoCapitalize="none" error={errors.username?.message} {...register('username')} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TextField label={t('firstName')} autoComplete="given-name" error={errors.firstName?.message} {...register('firstName')} />
        <TextField label={t('lastName')} autoComplete="family-name" error={errors.lastName?.message} {...register('lastName')} />
      </div>
      <TextField label={t('password')} type="password" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
      <TextField label={t('confirmPassword')} type="password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
      {failure && <ErrorNotice>{t(`errors.${failure}`)}</ErrorNotice>}
      <Button type="submit" loading={isSubmitting} className="w-full">
        {t('submitRegister')}
      </Button>
    </form>
  );
}
