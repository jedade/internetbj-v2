import { cn } from '@/lib/utils';

interface CustomIconProps {
  name: string;
  active?: boolean;
  className?: string;
  size?: number;
}

// nom utilisé dans le code → fichier de public/icon
const FILES: Record<string, string> = { analyses: 'analyse', 'a-propos': 'à propos' };
// pas de version pleine pour histoire/documentation : contour clair sur le fond bleu actif
const FILLED = new Set(['analyse', 'dashboard', 'domain_number_icon', 'internaut_number_icon', 'ip_number_icon', 'mesures', 'à propos']);

/** Icône de la maquette. Décorative : le texte voisin porte le sens. */
export function CustomIcon({ name, active = false, className, size = 24 }: CustomIconProps) {
  const file = FILES[name] ?? name;
  const icon = (folder: string, extra?: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={encodeURI(`/icon/${folder}/${file}.png`)} alt="" width={size} height={size} className={cn('object-contain', className, extra)} />
  );
  if (active) return icon(FILLED.has(file) ? 'Filled_icon' : 'Outline_icon_black');
  // les deux thèmes sont dans la page, le CSS choisit : pas de clignotement au chargement
  return (
    <>
      {icon('Outline_icon_white', 'dark:hidden')}
      {icon('Outline_icon_black', 'hidden dark:block')}
    </>
  );
}
