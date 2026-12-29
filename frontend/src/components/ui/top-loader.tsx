"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { BrandLoaderContent } from "./brand-loader";

const NAV_START_EVENT = "ibj-nav-start";
// le grand chargement n'apparaît que si l'attente dure (évite un flash sur les pages rapides)
const OVERLAY_DELAY_MS = 180;
// filet de sécurité : si la navigation n'aboutit jamais, on retire le chargement
const MAX_WAIT_MS = 20000;

/** À appeler avant un router.push() : affiche la barre et le chargement comme pour un lien. */
export function startNavigationLoader() {
  window.dispatchEvent(new CustomEvent(NAV_START_EVENT, { detail: { page: true } }));
}

/**
 * Chargement de navigation, partout sur le site :
 * - barre fine en dégradé en haut de l'écran dès le clic sur un lien interne ;
 * - si l'attente se prolonge, grand chargement centré (globe Internet.bj) par-dessus la page ;
 * - les deux disparaissent dès que la nouvelle page est affichée.
 * Un simple changement de filtre dans l'URL (?theme=…) n'affiche que la barre.
 */
export function TopLoader() {
  const t = useTranslations("common");
  const pathname = usePathname();
  const search = useSearchParams();
  const [progress, setProgress] = useState<number | null>(null);
  const [overlay, setOverlay] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const overlayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (timer.current) clearInterval(timer.current);
    if (overlayTimer.current) clearTimeout(overlayTimer.current);
    if (safety.current) clearTimeout(safety.current);
    timer.current = overlayTimer.current = safety.current = null;
  };

  // fin de navigation : la nouvelle URL est affichée
  useEffect(() => {
    clearTimers();
    setOverlay(false);
    setProgress((p) => (p === null ? null : 100));
    endTimer.current = setTimeout(() => setProgress(null), 300);
    return () => {
      if (endTimer.current) clearTimeout(endTimer.current);
    };
  }, [pathname, search]);

  useEffect(() => {
    const start = (page: boolean) => {
      if (timer.current) return;
      // une navigation qui démarre juste après la précédente ne doit pas être effacée par sa fin
      if (endTimer.current) clearTimeout(endTimer.current);
      setProgress(8);
      // avance vite puis ralentit, sans jamais atteindre 100 avant la fin réelle
      timer.current = setInterval(() => setProgress((p) => (p === null ? null : p + (90 - p) * 0.08)), 200);
      if (page) overlayTimer.current = setTimeout(() => setOverlay(true), OVERLAY_DELAY_MS);
      safety.current = setTimeout(() => {
        clearTimers();
        setOverlay(false);
        setProgress(null);
      }, MAX_WAIT_MS);
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      start(url.pathname !== window.location.pathname);
    };
    const onNavStart = (e: Event) => start((e as CustomEvent<{ page?: boolean }>).detail?.page !== false);
    document.addEventListener("click", onClick, true);
    window.addEventListener(NAV_START_EVENT, onNavStart);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(NAV_START_EVENT, onNavStart);
      clearTimers();
    };
  }, []);

  return (
    <>
      {progress !== null && (
        <div className="fixed top-0 left-0 right-0 z-[10000] h-1 pointer-events-none" role="progressbar" aria-label={t("loading")} aria-valuenow={Math.round(progress)}>
          <div
            className="h-full ibj-topbar rounded-r-full shadow-[0_0_12px_rgba(27,118,255,0.8)]"
            style={{ width: `${progress}%`, opacity: progress >= 100 ? 0 : 1, transition: "width 200ms ease-out, opacity 250ms ease 100ms" }}
          />
        </div>
      )}
      {overlay && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/75 backdrop-blur-sm ibj-fade-in" aria-busy="true">
          <BrandLoaderContent />
        </div>
      )}
    </>
  );
}
