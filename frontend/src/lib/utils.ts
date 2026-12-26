import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Fonction utilitaire pour formater les nombres
export function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'k';
  }
  return num.toString();
}

// Fonction pour formater les adresses IP
export function formatIPAddress(ip: string): string {
  return ip.trim();
}

// Fonction pour obtenir le flag d'un pays
export function getCountryFlag(countryCode: string): string {
  const flags: { [key: string]: string } = {
    'fr': '🇫🇷',
    'en': '🇬🇧',
    'bj': '🇧🇯',
  };
  return flags[countryCode.toLowerCase()] || '🌍';
}

/** Lien externe sûr : http(s) uniquement (pas de « javascript: » venu d'une source importée). */
export function safeHref(url?: string | null): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
}
