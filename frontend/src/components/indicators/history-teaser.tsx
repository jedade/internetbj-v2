"use client";

import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Star } from "lucide-react";
import { Link } from "@/i18n/routing";
import { useMilestones, useSeries } from "@/hooks/use-indicators";
import { MilestoneCurve } from "./milestone-curve";
import { BrandSpinner } from "@/components/ui/brand-loader";
import { ErrorNotice } from "@/components/ui/notice";

/** Tableau de bord : la courbe des internautes depuis 1990 et les derniers temps forts de la frise. */
export function HistoryTeaser() {
  const t = useTranslations("journey");
  const locale = useLocale();
  const milestones = useMilestones();
  const curve = useSeries(["wb_users"]);
  const all = milestones.data?.items ?? [];
  const highlights = all.filter((m) => m.highlight);
  const latest = all.slice(-4).reverse();
  const series = curve.data?.series[0];

  return (
    <section aria-labelledby="journey-title" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="journey-title" className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">
            {t("title")}
          </h2>
          <p className="text-sm text-text-secondary dark:text-gray-400 mt-0.5">{t("subtitle")}</p>
        </div>
        <Link href="/histoire" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          {t("seeHistory")}
          <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        <div className="xl:col-span-2 bg-card rounded-xl shadow-card p-4 sm:p-6">
          {series && all.length ? (
            <>
              <p className="font-medium text-text-primary dark:text-white mb-3">{series.name}</p>
              <MilestoneCurve series={series} milestones={highlights} height={280} />
              <p className="mt-2 text-xs text-text-secondary dark:text-gray-400 line-clamp-1">{t("source", { source: series.source })}</p>
            </>
          ) : milestones.error || curve.error || !(milestones.loading || curve.loading) ? (
            <ErrorNotice
              onRetry={() => {
                if (milestones.error) milestones.retry();
                if (curve.error) curve.retry();
              }}
            />
          ) : (
            <div className="h-[300px] flex items-center justify-center">
              <BrandSpinner size="md" />
            </div>
          )}
        </div>
        <div className="bg-card rounded-xl shadow-card p-4 sm:p-6">
          <p className="font-medium text-text-primary dark:text-white mb-3">{t("latest")}</p>
          <ol className="relative border-l-2 border-black/10 dark:border-white/10 ml-1.5 space-y-4">
            {latest.map((m) => (
              <li key={m.id} className="relative pl-5">
                <span className="absolute -left-[7px] top-1 w-3 h-3 rounded-full bg-primary ring-4 ring-card" aria-hidden />
                <p className="text-xs font-semibold text-text-secondary dark:text-gray-400 tabular-nums">
                  {m.month
                    ? new Date(m.year, m.month - 1, 1).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { month: "long", year: "numeric" })
                    : m.year}
                  {m.highlight && <Star className="inline w-3 h-3 ml-1 -mt-0.5 fill-primary text-primary" aria-hidden />}
                </p>
                <Link href={{ pathname: "/histoire", hash: `jalon-${m.id}` }} className="text-sm text-text-primary dark:text-gray-200 hover:text-primary leading-snug">
                  {m.title}
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
