/**
 * Utilitaires pour la gestion des polices SF UI Display
 */

// Types pour les poids de police disponibles
export type FontWeight = 
  | 'thin'       // 100
  | 'ultralight' // 200
  | 'light'      // 300
  | 'regular'    // 400
  | 'medium'     // 500
  | 'semibold'   // 600
  | 'bold'       // 700
  | 'heavy'      // 800
  | 'black';     // 900

// Mapping des poids vers les valeurs numériques
export const fontWeightMap: Record<FontWeight, number> = {
  thin: 100,
  ultralight: 200,
  light: 300,
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  heavy: 800,
  black: 900,
};

// Classes CSS pour les poids de police
export const fontWeightClasses: Record<FontWeight, string> = {
  thin: 'font-sf-thin',
  ultralight: 'font-sf-ultralight',
  light: 'font-sf-light',
  regular: 'font-sf-regular',
  medium: 'font-sf-medium',
  semibold: 'font-sf-semibold',
  bold: 'font-sf-bold',
  heavy: 'font-sf-heavy',
  black: 'font-sf-black',
};

// Fonction utilitaire pour obtenir la classe CSS d'un poids de police
export function getFontWeightClass(weight: FontWeight): string {
  return fontWeightClasses[weight];
}

// Fonction utilitaire pour obtenir la valeur numérique d'un poids de police
export function getFontWeightValue(weight: FontWeight): number {
  return fontWeightMap[weight];
}

// Classes prédéfinies pour les composants courants
export const fontClasses = {
  // Titres
  heading: {
    h1: 'font-sf-bold text-3xl',
    h2: 'font-sf-semibold text-2xl',
    h3: 'font-sf-semibold text-xl',
    h4: 'font-sf-medium text-lg',
    h5: 'font-sf-medium text-base',
    h6: 'font-sf-medium text-sm',
  },
  
  // Corps de texte
  body: {
    large: 'font-sf-regular text-lg',
    base: 'font-sf-regular text-base',
    small: 'font-sf-regular text-sm',
    xs: 'font-sf-regular text-xs',
  },
  
  // Éléments d'interface
  ui: {
    button: 'font-sf-semibold text-base',
    buttonSmall: 'font-sf-medium text-sm',
    label: 'font-sf-medium text-sm',
    caption: 'font-sf-regular text-xs',
    overline: 'font-sf-medium text-2xs uppercase tracking-wide',
  },
  
  // Navigation
  navigation: {
    primary: 'font-sf-medium text-base',
    secondary: 'font-sf-regular text-sm',
    breadcrumb: 'font-sf-regular text-sm',
  },
  
  // Tableaux et données
  data: {
    header: 'font-sf-semibold text-sm',
    cell: 'font-sf-regular text-sm',
    number: 'font-sf-medium text-base',
  },
} as const;

// Fonction pour combiner les classes de police avec d'autres classes
export function combineFontClasses(fontClass: string, additionalClasses?: string): string {
  return additionalClasses ? `${fontClass} ${additionalClasses}` : fontClass;
}
