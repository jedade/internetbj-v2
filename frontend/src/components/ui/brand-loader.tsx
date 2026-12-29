"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const SIZES = { xs: 20, sm: 40, md: 72, lg: 112, xl: 152 } as const;

/**
 * Indicateur de chargement Internet.bj : le globe du logo, deux arcs en orbite
 * (dégradé de la marque) et un halo qui respire.
 */
export function BrandSpinner({ size = "md", className }: { size?: keyof typeof SIZES; className?: string }) {
  const px = SIZES[size];
  const id = useId();
  return (
    <span className={cn("relative inline-block shrink-0", className)} style={{ width: px, height: px }} aria-hidden>
      {size !== "xs" && <span className="absolute inset-[12%] rounded-full bg-primary/25 ibj-halo" />}
      <svg viewBox="0 0 100 100" className="absolute inset-0 ibj-orbit">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1b76ff" />
            <stop offset="100%" stopColor="#5c9cff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="44" fill="none" stroke={`url(#${id})`} strokeWidth={size === "xs" ? 10 : 6} strokeLinecap="round" strokeDasharray="190 87" />
      </svg>
      {size !== "xs" && (
        <svg viewBox="0 0 100 100" className="absolute inset-[9%] ibj-orbit-rev">
          <circle cx="50" cy="50" r="44" fill="none" stroke="#00b894" strokeWidth="4" strokeLinecap="round" strokeDasharray="40 236" />
          <circle cx="50" cy="6" r="5" fill="#00b894" />
        </svg>
      )}
      {size !== "xs" && (
        // globe du logo dessiné en SVG : visible tout de suite, même sur une connexion lente
        <svg viewBox="0 0 40 40" className="absolute inset-[24%] w-[52%] h-[52%] ibj-breathe text-primary">
          <g fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.9">
            <circle cx="20" cy="20" r="17" />
            <ellipse cx="20" cy="20" rx="7.5" ry="17" />
            <path d="M3 20h34M6 11h28M6 29h28" />
          </g>
          <g fill="currentColor">
            <circle cx="12" cy="9" r="2" />
            <circle cx="29" cy="14" r="2.4" />
            <circle cx="15" cy="27" r="1.8" />
            <circle cx="27" cy="30" r="2" />
          </g>
          <path d="M12 9L29 14L15 27L27 30" fill="none" stroke="#5c9cff" strokeWidth="1" />
        </svg>
      )}
    </span>
  );
}

const stripDots = (s: string) => s.replace(/(\.{3}|…)\s*$/, "");

function Dots() {
  return (
    <span className="inline-flex gap-1 ml-1 align-middle" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="w-1 h-1 rounded-full bg-primary ibj-dot" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </span>
  );
}

/** Bloc de chargement (dans une carte, une section). */
export function InlineLoader({ label, size = "md", className, height }: { label?: string; size?: "sm" | "md"; className?: string; height?: number }) {
  const t = useTranslations("common");
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 py-8", className)} style={height ? { minHeight: height } : undefined} role="status" aria-live="polite">
      <BrandSpinner size={size} />
      <p className="text-sm text-text-secondary dark:text-gray-400">
        {stripDots(label ?? t("loading"))}
        <Dots />
      </p>
    </div>
  );
}

/** Grand chargement centré : globe, nom du site et message animé. */
export function BrandLoaderContent({ label }: { label?: string }) {
  const t = useTranslations("common");
  return (
    <div className="flex flex-col items-center justify-center gap-6 text-center" role="status" aria-live="polite">
      <BrandSpinner size="xl" />
      <div className="space-y-1">
        <p className="text-2xl font-semibold tracking-wide text-text-primary dark:text-white">
          Internet<span className="text-primary">.bj</span>
        </p>
        <p className="text-base text-text-secondary dark:text-gray-400">
          {stripDots(label ?? t("loading"))}
          <Dots />
        </p>
      </div>
    </div>
  );
}

/** Écran de chargement d'une page (route `loading.tsx`) : centré dans toute la fenêtre. */
export function BrandLoader({ label }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-background ibj-fade-in">
      <BrandLoaderContent label={label} />
    </div>
  );
}

/** Carte fantôme animée, à la taille d'une carte de chiffre. */
export function SkeletonCard({ className, lines = 2 }: { className?: string; lines?: number }) {
  return (
    <div className={cn("bg-card rounded-xl shadow-card p-4 sm:p-6 space-y-3", className)} aria-hidden>
      <div className="h-4 w-2/3 rounded ibj-skeleton" />
      <div className="h-8 w-1/2 rounded ibj-skeleton" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-3 rounded ibj-skeleton" style={{ width: `${80 - i * 20}%` }} />
      ))}
    </div>
  );
}
