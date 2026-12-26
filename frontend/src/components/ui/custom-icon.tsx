'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

interface CustomIconProps {
  name: string;
  active?: boolean;
  className?: string;
  size?: number;
}

const FILLED = new Set(['analyse', 'dashboard', 'domain_number_icon', 'internaut_number_icon', 'ip_number_icon', 'mesures', 'à propos']);

export function CustomIcon({ name, active = false, className = "", size = 24 }: CustomIconProps) {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // S'assurer que le composant est monté côté client
  useEffect(() => {
    setMounted(true);
  }, []);

  // Mapping des noms d'icônes
  const iconMapping: Record<string, string> = {
    'dashboard': 'dashboard',
    'mesures': 'mesures', 
    'analyses': 'analyse',
    'speedtest': 'mesures', // Utilise temporairement l'icône mesures
    'a-propos': 'à propos',
    'histoire': 'histoire',
    'documentation': 'documentation',
    'deconnexion': 'deconnexion',
    'internaut_number_icon': 'internaut_number_icon',
    'domain_number_icon': 'domain_number_icon',
    'ip_number_icon': 'ip_number_icon'
  };

  const iconName = iconMapping[name] || name;
  // Pas de version pleine pour histoire/documentation : contour clair sur le fond bleu actif
  const activePath = FILLED.has(iconName) ? `/icon/Filled_icon/${iconName}.png` : `/icon/Outline_icon_black/${iconName}.png`;

  // Déterminer le chemin de l'icône
  const getIconPath = () => {
    if (active) {
      return activePath;
    }
    
    // Utiliser un thème par défaut si pas encore monté ou thème indéfini
    // Cela évite les erreurs d'hydratation
    const currentTheme = mounted ? theme : 'light';
    const outlineFolder = currentTheme === 'light' ? 'Outline_icon_white' : 'Outline_icon_black';
    return `/icon/${outlineFolder}/${iconName}.png`;
  };

  // Afficher une icône par défaut pendant le chargement pour éviter l'hydratation mismatch
  if (!mounted) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={active ? activePath : `/icon/Outline_icon_black/${iconName}.png`}
        alt={`${name} icon`}
        className={className}
        style={{ 
          width: size, 
          height: size,
          objectFit: 'contain'
        }}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getIconPath()}
      alt={`${name} icon`}
      className={className}
      style={{ 
        width: size, 
        height: size,
        objectFit: 'contain'
      }}
    />
  );
}
