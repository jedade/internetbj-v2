import type { ComponentProps } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const BASE =
  'inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';
const VARIANTS = {
  primary: 'bg-primary hover:bg-primary-dark text-white',
  outline: 'border border-border text-text-secondary hover:bg-background',
};

/** Classes d'un bouton, à mettre aussi sur un lien. */
export const buttonClass = (variant: keyof typeof VARIANTS = 'primary', className?: string) => cn(BASE, VARIANTS[variant], className);

interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS;
  loading?: boolean;
}

export function Button({ variant, loading = false, disabled, className, children, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || loading} className={buttonClass(variant, className)} {...props}>
      {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
