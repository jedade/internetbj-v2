import type { ReactNode } from 'react';
import Image from 'next/image';

/** Cadre des pages de compte ouvertes depuis un e-mail (activation, mot de passe). */
export function AccountCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-dvh flex items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md bg-card rounded-2xl shadow-card p-6 sm:p-8 space-y-6 text-text-primary">
        <Image src="/full-logo.svg" alt="Internet.bj" width={176} height={80} unoptimized className="h-20 w-auto mx-auto" />
        <h1 className="text-2xl font-semibold text-text-secondary text-center">{title}</h1>
        {children}
      </div>
    </main>
  );
}
