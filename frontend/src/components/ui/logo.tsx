'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';

interface LogoProps {
  /** fichier présent dans public/Logo/White_theme et public/Logo/Dark_theme */
  file: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
}

/** Logo selon le thème. Les deux versions sont dans la page et le CSS choisit : pas de clignotement au chargement. */
export function Logo({ file, className, alt, ...size }: LogoProps) {
  return (
    <>
      <Image src={`/Logo/White_theme/${file}`} alt={alt} {...size} className={cn(className, 'dark:hidden')} />
      <Image src={`/Logo/Dark_theme/${file}`} alt={alt} {...size} className={cn(className, 'hidden dark:block')} />
    </>
  );
}
