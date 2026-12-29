'use client';

import { useId, useState, type ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id' | 'className'> {
  label: string;
  error?: string;
}

/** Champ de formulaire : libellé, erreur annoncée, bouton « afficher » pour un mot de passe. */
export function TextField({ label, error, type = 'text', ...input }: TextFieldProps) {
  const id = useId();
  const t = useTranslations('auth');
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const Icon = visible ? EyeOff : Eye;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-text-primary mb-2">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          {...input}
          className={cn(
            'w-full px-4 py-3 rounded-lg border bg-background text-text-secondary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:border-transparent transition-all disabled:opacity-60',
            isPassword && 'pr-12',
            error ? 'border-error focus:ring-error' : 'border-border focus:ring-primary',
          )}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={t(visible ? 'hidePassword' : 'showPassword')}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-secondary cursor-pointer"
          >
            <Icon className="w-5 h-5" aria-hidden />
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-error">
          {error}
        </p>
      )}
    </div>
  );
}
