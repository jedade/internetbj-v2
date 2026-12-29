import { z } from 'zod';

/** Traduction d'une clé de « auth.validation ». */
type T = (key: string) => string;

// règle du serveur (validateurs de mot de passe Django) : 8 caractères au moins
export const PASSWORD_MIN = 8;

const username = (t: T) => z.string().trim().min(1, t('usernameRequired'));
const email = (t: T) => z.string().trim().min(1, t('emailRequired')).pipe(z.email(t('emailInvalid')));
const newPassword = (t: T) => z.string().min(PASSWORD_MIN, t('passwordMin'));
const same = <S extends { password: string; confirmPassword: string }>(d: S) => d.password === d.confirmPassword;

export const loginSchema = (t: T) => z.object({ username: username(t), password: z.string().min(1, t('passwordRequired')) });

export const registerSchema = (t: T) =>
  z
    .object({
      email: email(t),
      username: username(t).pipe(z.string().min(3, t('usernameMin'))),
      firstName: z.string().trim().min(1, t('firstNameRequired')),
      lastName: z.string().trim().min(1, t('lastNameRequired')),
      password: newPassword(t),
      confirmPassword: z.string(),
    })
    .refine(same, { message: t('passwordMismatch'), path: ['confirmPassword'] });

export const emailSchema = (t: T) => z.object({ email: email(t) });

export const newPasswordSchema = (t: T) =>
  z
    .object({ password: newPassword(t), confirmPassword: z.string() })
    .refine(same, { message: t('passwordMismatch'), path: ['confirmPassword'] });

export type LoginFormData = z.infer<ReturnType<typeof loginSchema>>;
export type RegisterFormData = z.infer<ReturnType<typeof registerSchema>>;
export type EmailFormData = z.infer<ReturnType<typeof emailSchema>>;
export type NewPasswordFormData = z.infer<ReturnType<typeof newPasswordSchema>>;
