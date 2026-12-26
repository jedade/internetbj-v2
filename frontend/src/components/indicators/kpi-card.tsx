"use client";

import { useLocale, useTranslations } from "next-intl";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { formatChange, formatFull, formatParts, formatPeriod } from "@/lib/indicators-format";
import type { SnapshotItem } from "@/types/indicators";

/** Carte « chiffre clé » au style des StatCard existantes. */
export function KpiCard({ item, className }: { item: SnapshotItem; className?: string }) {
  const locale = useLocale();
  const t = useTranslations("indicators");
  const l = item.latest;
  const change = formatChange(l?.change_pct, locale);
  const parts = formatParts(l?.value, item.unit, locale);
  const up = (l?.change_pct ?? 0) > 0;
  const flat = l?.change_pct === 0;
  // La couleur n'exprime « mieux / moins bien » que si l'indicateur a un sens défini (règle de santé)
  const better = item.health && !flat ? (item.health.higher_is_better ? up : !up) : null; // 0 % : neutre
  const ChangeIcon = flat ? ArrowRight : up ? ArrowUpRight : ArrowDownRight;

  return (
    <Link
      href={{ pathname: "/indicateurs/explorer", query: { theme: item.theme?.slug ?? "", metric: item.slug } }}
      className={cn(
        "group bg-card rounded-xl p-4 sm:p-6 shadow-card hover:shadow-card-hover transition-shadow duration-200 flex flex-col justify-between gap-3",
        className,
      )}
      title={`${item.name} — ${t("source")} : ${item.source}`}
    >
      <h3 className="text-sm sm:text-base text-text-primary dark:text-white leading-tight line-clamp-2">{item.name}</h3>
      <p className="text-2xl sm:text-3xl font-bold text-text-secondary dark:text-white tracking-wide break-words" title={l ? formatFull(l.value, item.unit, locale) : undefined}>
        {parts.num}
        {parts.unit && <span className="ml-1.5 text-sm sm:text-base font-medium text-text-secondary dark:text-gray-400">{parts.unit}</span>}
      </p>
      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm text-text-secondary dark:text-gray-400">
        <span>{l ? formatPeriod(l.period, locale) : "—"}</span>
        {change && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-medium",
              better === null ? "text-text-secondary dark:text-gray-300" : better ? "text-[#00B69B]" : "text-red-500",
            )}
            title={t("vsPrevious")}
          >
            <ChangeIcon className="w-3.5 h-3.5" aria-hidden />
            {change}
          </span>
        )}
      </div>
    </Link>
  );
}
