'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const TitleContext = createContext<{ title: string | null; setTitle: (t: string | null) => void } | null>(null);

export function PageTitleProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  const value = useMemo(() => ({ title, setTitle }), [title]);
  return <TitleContext.Provider value={value}>{children}</TitleContext.Provider>;
}

export const useCurrentTitle = () => useContext(TitleContext)?.title ?? null;

/** Remplace le titre de l'en-tête tant que la page est affichée (sinon : titre de la page dans NAVIGATION). */
export function usePageTitle(title: string | undefined) {
  const setTitle = useContext(TitleContext)?.setTitle;
  useEffect(() => {
    if (!title || !setTitle) return;
    setTitle(title);
    return () => setTitle(null);
  }, [title, setTitle]);
}
