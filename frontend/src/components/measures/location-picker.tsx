"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Crosshair, Loader2, MapPin, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMeasureLocation } from "@/hooks/use-measure-location";
import { measuresApi, type CommuneRef } from "@/lib/measures-api";

/**
 * Choix de la position d'une mesure : position de l'appareil (précise, avec accord) ou commune.
 * Sans choix, le serveur se rabat sur la géolocalisation IP (souvent la ville du fournisseur).
 */
export function LocationPicker({ className }: { className?: string }) {
  const t = useTranslations("measures.location");
  const { location, locating, error, requestPrecise, chooseCommune, clear } = useMeasureLocation();
  const [communes, setCommunes] = useState<CommuneRef[]>([]);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    measuresApi
      .communes()
      .then((g) => setCommunes(g.features.map((f) => f.properties)))
      .catch(() => setCommunes([]));
  }, []);

  const byDepartment = useMemo(() => {
    const m = new Map<string, CommuneRef[]>();
    communes.forEach((c) => m.set(c.department, [...(m.get(c.department) ?? []), c]));
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b, "fr"));
  }, [communes]);

  const showPicker = picking || error === "denied" || error === "unavailable";

  return (
    <section className={cn("bg-card rounded-xl shadow-card p-4 sm:p-5 space-y-3", className)} aria-labelledby="loc-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <MapPin className="w-6 h-6 text-primary shrink-0 mt-0.5" aria-hidden />
          <div className="min-w-0">
            <h2 id="loc-title" className="font-medium text-text-primary dark:text-white">
              {t("title")}
            </h2>
            {location ? (
              <p className="text-sm text-text-primary dark:text-gray-200">
                <span className="font-semibold">{location.commune ? `${location.commune.name} (${location.commune.department})` : t("unknownCommune")}</span>
                <span className="text-text-secondary dark:text-gray-400">
                  {" · "}
                  {t(location.source === "gps" ? "gps" : "manual")}
                  {location.source === "gps" && location.accuracy ? ` · ${t("accuracy", { m: Math.round(location.accuracy) })}` : ""}
                </span>
              </p>
            ) : (
              <p className="text-sm text-text-secondary dark:text-gray-400">{t("none")}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={requestPrecise}
            disabled={locating}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white text-sm font-medium shadow-md hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {locating ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Crosshair className="w-4 h-4" aria-hidden />}
            {locating ? t("locating") : t("precise")}
          </button>
          <button
            type="button"
            onClick={() => setPicking((v) => !v)}
            className="px-3 py-2 rounded-lg bg-background text-sm font-medium text-text-primary dark:text-gray-200 hover:text-primary cursor-pointer"
          >
            {location ? t("change") : t("choose")}
          </button>
          {location && (
            <button type="button" onClick={clear} className="p-2 rounded-lg text-text-secondary hover:text-primary cursor-pointer" aria-label={t("forget")} title={t("forget")}>
              <X className="w-4 h-4" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-sm text-[#8a5d00] dark:text-[#fbc94a]">{t(error)}</p>}

      {showPicker && (
        <label className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm">
          <span className="text-text-secondary">{t("chooseLabel")}</span>
          <select
            defaultValue={location?.source === "manual" ? location.commune?.code : ""}
            onChange={(e) => {
              const c = communes.find((x) => x.code === e.target.value);
              if (c) {
                chooseCommune(c);
                setPicking(false);
              }
            }}
            className="px-3 py-2 rounded-lg bg-background text-text-primary dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40 cursor-pointer sm:min-w-72"
          >
            <option value="" disabled>
              —
            </option>
            {byDepartment.map(([dep, list]) => (
              <optgroup key={dep} label={dep}>
                {list.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}

      <p className="text-xs text-text-secondary dark:text-gray-400">{t("why")}</p>
    </section>
  );
}
