"use client";

import { useTranslations } from "next-intl";
import { Globe2, Gauge, Network, Route, ShieldCheck, Ban } from "lucide-react";
import { cn } from "@/lib/utils";
import { IllustratedTile } from "@/components/ui/illustrated-tile";

/**
 * Catalogue des mesures proposées. Pour en activer une : passer `available` à true
 * et afficher son test sur la page Mesures (le débit est le seul disponible aujourd'hui).
 */
const TYPES = [
  { key: "speed", Icon: Gauge, available: true },
  { key: "dns", Icon: Globe2, available: true },
  { key: "ipv6", Icon: Network, available: true },
  { key: "rpki", Icon: Route, available: true },
  { key: "web", Icon: ShieldCheck, available: false },
  { key: "access", Icon: Ban, available: false },
] as const;

export type MeasureTypeKey = (typeof TYPES)[number]["key"];

export function MeasureTypes({ current = "speed", onSelect }: { current?: MeasureTypeKey; onSelect?: (k: MeasureTypeKey) => void }) {
  const t = useTranslations("measures.types");
  return (
    <section aria-labelledby="measure-types-title" className="space-y-3">
      <div>
        <h2 id="measure-types-title" className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">
          {t("title")}
        </h2>
        <p className="text-sm text-text-secondary dark:text-gray-400 mt-0.5">{t("intro")}</p>
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {TYPES.map(({ key, Icon, available }) => {
          const active = key === current;
          return (
            <li key={key} aria-current={active ? "true" : undefined} className="flex">
              <button
                type="button"
                disabled={!available}
                onClick={() => onSelect?.(key)}
                className={cn("flex w-full text-left rounded-xl", available ? "cursor-pointer" : "cursor-not-allowed")}
              >
              <IllustratedTile
                className={cn("w-full", active && "ring-2 ring-primary", !available && "opacity-80")}
                title={<span className="font-medium">{t(`items.${key}.name`)}</span>}
                icon={Icon}
                badge={
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                      available ? "bg-primary text-white" : "bg-background text-text-secondary dark:text-gray-400",
                    )}
                  >
                    {active ? t("current") : available ? t("available") : t("soon")}
                  </span>
                }
                description={t(`items.${key}.desc`)}
              />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
