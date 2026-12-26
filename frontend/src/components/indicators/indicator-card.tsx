"use client";

import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useSeries } from "@/hooks/use-indicators";
import { IndicatorChart } from "./indicator-chart";
import { BrandSpinner } from "@/components/ui/brand-loader";

/** Carte autonome : charge un indicateur et affiche son graphique, sa source et un lien vers l'explorateur. */
export function IndicatorCard({
  slug,
  title,
  from,
  height = 280,
  className,
}: {
  slug: string;
  title?: string;
  from?: number;
  height?: number;
  className?: string;
}) {
  const t = useTranslations("indicators");
  const { data, loading, error } = useSeries([slug], from);
  const series = data?.series[0];

  return (
    <div className={cn("bg-card rounded-xl p-4 sm:p-6 shadow-card flex flex-col", className)}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <h3 className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">{title ?? series?.name ?? "…"}</h3>
        {series && (
          <Link
            href={{ pathname: "/indicateurs/explorer", query: { theme: series.theme?.slug ?? "", metric: slug } }}
            className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            {t("exploreShort")}
            <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          </Link>
        )}
      </div>
      {loading && !series ? (
        <div className="flex items-center justify-center" style={{ height }}>
          <BrandSpinner size="md" />
        </div>
      ) : error || !series ? (
        <p className="flex items-center justify-center text-text-secondary" style={{ height }}>
          {t("error")}
        </p>
      ) : (
        <>
          <IndicatorChart series={series} height={height} />
          <p className="mt-2 text-xs text-text-secondary dark:text-gray-400 line-clamp-1" title={series.source}>
            {t("source")} : {series.source}
          </p>
        </>
      )}
    </div>
  );
}
