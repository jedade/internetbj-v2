'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** nom lu par les lecteurs d'écran */
  label: string;
  className?: string;
  children: ReactNode;
}

/** Fenêtre modale sur l'élément natif <dialog> : le navigateur gère le focus, Échap et le fond inactif. */
export function Dialog({ open, ...props }: DialogProps) {
  return open ? <OpenDialog {...props} /> : null;
}

function OpenDialog({ onClose, label, className, children }: Omit<DialogProps, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations('common');

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className={cn(
        'm-auto w-[calc(100%-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-card text-text-primary shadow-2xl p-0 ibj-fade-in',
        'backdrop:bg-black/50 backdrop:backdrop-blur-sm',
        className,
      )}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t('close')}
        className="absolute top-3 right-3 z-10 p-2 rounded-full text-text-secondary bg-card/80 hover:bg-background transition-colors cursor-pointer"
      >
        <X className="w-5 h-5" aria-hidden />
      </button>
      {children}
    </dialog>
  );
}
