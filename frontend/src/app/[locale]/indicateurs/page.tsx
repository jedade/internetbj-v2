"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, ChevronDown, Download } from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";
import { Link } from "@/i18n/routing";
import { KpiCard } from "@/components/indicators/kpi-card";
import { HealthPanel } from "@/components/indicators/health-panel";
import { YearSelect } from "@/components/indicators/year-select";
import { indicatorsApi } from "@/lib/indicators-api";
import { useHealth, useSnapshot, useThemes, useYears } from "@/hooks/use-indicators";
import type { IndicatorTheme, PillarSlug } from "@/types/indicators";
import { BrandSpinner, SkeletonCard } from "@/components/ui/brand-loader";

const PILLAR_ORDER: PillarSlug[] = ["acces", "prix-qualite", "infrastructures", "securite", "marche"];

export default function IndicateursPage() {
  const t = useTranslations("indicators");
  const tO = useTranslations("overview");
  const [year, setYear] = useState<number | null>(null);
  const years = useYears();
  const snapshot = useSnapshot(year);
  const health = useHealth(year);
  const themes = useThemes();

  // thèmes rangés par grand domaine
  const byPillar = new Map<PillarSlug, IndicatorTheme[]>();
  (themes.data ?? []).forEach((th) => {
    if (!th.pillar) return;
    byPillar.set(th.pillar, [...(byPillar.get(th.pillar) ?? []), th]);
  });

  return (
    <MainLayout title={t("title")}>
      <div className="space-y-6 sm:space-y-8 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-sm sm:text-base text-text-secondary dark:text-gray-400">{t("subtitle")}</p>
          <div className="flex items-center gap-3">
            <YearSelect years={years.data ?? []} value={year} onChange={setYear} />
            <Link
              href="/indicateurs/explorer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white text-sm font-medium shadow-md hover:opacity-95"
            >
              {t("exploreShort")}
              <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
          </div>
        </div>

        {/* Catalogue : volume, export complet, renvoi vers la synthèse du tableau de bord */}
        <section className="bg-card rounded-xl shadow-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <p className="font-medium text-text-primary dark:text-white">
              {t("stats", {
                metrics: (themes.data ?? []).reduce((n, th) => n + th.metrics, 0),
                themes: (themes.data ?? []).length,
                domains: new Set((themes.data ?? []).map((th) => th.pillar)).size,
              })}
            </p>
            <Link href="/" className="text-sm text-primary hover:underline">
              {t("dashboardLink")}
            </Link>
          </div>
          <div className="flex items-center gap-1.5">
            <Download className="w-4 h-4 text-text-secondary" aria-hidden />
            <span className="text-sm text-text-secondary mr-1">{t("exportAll")}</span>
            {(["csv", "xlsx", "json"] as const).map((f) => (
              <a
                key={f}
                href={indicatorsApi.exportUrl({ format: f })}
                className="px-2.5 py-1 rounded-md bg-background text-xs font-semibold text-text-secondary hover:text-primary uppercase"
              >
                {f === "xlsx" ? "Excel" : f}
              </a>
            ))}
          </div>
        </section>

        {/* 3. Domaines → thèmes → explorateur */}
        <section aria-labelledby="themes-title" className="space-y-4">
          <h2 id="themes-title" className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">
            {tO("domains")}
          </h2>
          {PILLAR_ORDER.filter((p) => byPillar.has(p)).map((p) => (
            <div key={p} id={`domaine-${p}`} className="space-y-2 scroll-mt-4">
              <div>
                <h3 className="text-sm uppercase tracking-wide font-semibold text-primary">{tO(`pillars.${p}.name`)}</h3>
                <p className="text-sm text-text-secondary dark:text-gray-400">{tO(`pillars.${p}.description`)}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                {byPillar.get(p)!.map((th) => (
                  <Link
                    key={th.slug}
                    href={{ pathname: "/indicateurs/explorer", query: { theme: th.slug } }}
                    className="bg-card rounded-xl p-4 shadow-card hover:shadow-card-hover transition-shadow"
                  >
                    <p className="font-medium text-text-primary dark:text-white">{th.name}</p>
                    {th.description && <p className="text-sm text-text-secondary dark:text-gray-400 mt-1 line-clamp-2">{th.description}</p>}
                    <p className="text-xs text-primary mt-2">{t("indicatorsCount", { count: th.metrics })}</p>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </section>

        {/* 2. Chiffres clés */}
        <section aria-labelledby="kpi-title" className="space-y-3">
          <h2 id="kpi-title" className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">
            {t("keyFigures")} {year ? `· ${year}` : ""}
          </h2>
          {snapshot.loading && !snapshot.data ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6" aria-hidden>
              {Array.from({ length: 8 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          ) : snapshot.error ? (
            <ErrorBox />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {snapshot.data?.items.map((it) => <KpiCard key={it.slug} item={it} />)}
            </div>
          )}
        </section>

        {/* 4. Détail de l'évaluation, replié */}
        {health.data ? (
          <details className="group">
            <summary className="list-none cursor-pointer inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
              <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" aria-hidden />
              {t("healthDetails", { count: health.data.items.length })}
            </summary>
            <div className="mt-3">
              <HealthPanel report={health.data} />
            </div>
          </details>
        ) : health.loading ? (
          <Loading />
        ) : null}
      </div>
    </MainLayout>
  );
}

function Loading() {
  const t = useTranslations("common");
  return (
    <div className="flex items-center justify-center py-12 text-text-secondary gap-3">
      <BrandSpinner size="sm" />
      {t("loading")}
    </div>
  );
}

function ErrorBox() {
  const t = useTranslations("indicators");
  return (
    <div className="bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 p-4 text-red-700 dark:text-red-300">{t("error")}</div>
  );
}
