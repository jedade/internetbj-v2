'use client';

import { useSyncExternalStore } from 'react';
import { useTheme } from 'next-themes';

const never = () => () => {};

/** Vrai une fois la page prise en main par le navigateur (faux pendant le rendu serveur). */
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);

/** Thème réellement affiché, y compris quand il suit le système ; clair pendant le rendu serveur. */
export function useDark(): boolean {
  const { resolvedTheme } = useTheme();
  return useMounted() && resolvedTheme === 'dark';
}
