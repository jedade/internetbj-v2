"use client";

import { useTranslations } from "next-intl";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";

interface YearSelectProps {
  years: number[];
  value: number | null;
  onChange: (year: number | null) => void;
  minYear?: number;
  className?: string;
}

/** Sélecteur d'année ; « Dernières données » = valeur null. */
export function YearSelect({ years, value, onChange, minYear = 1995, className }: YearSelectProps) {
  const t = useTranslations("indicators");
  const options = [...years].filter((y) => y >= minYear).sort((a, b) => b - a);
  return (
    <label className={cn("inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-card shadow-card", className)} title={t("yearHint")}>
      <CalendarDays className="w-4 h-4 text-primary" aria-hidden />
      <span className="sr-only">{t("year")}</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        className="bg-transparent text-sm font-semibold text-text-secondary dark:text-white focus:outline-none cursor-pointer"
      >
        <option value="">{t("latest")}</option>
        {options.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </label>
  );
}
