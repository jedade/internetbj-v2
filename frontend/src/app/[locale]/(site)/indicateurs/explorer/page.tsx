"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ChevronRight, Download, ExternalLink, Search } from "lucide-react";
import { Link, useRouter } from "@/i18n/routing";
import { cn, safeHref } from "@/lib/utils";
import { IndicatorChart } from "@/components/indicators/indicator-chart";
import { HealthBadge } from "@/components/indicators/health-badge";
import { useCatalog, useSeries, useThemes } from "@/hooks/use-indicators";
import { indicatorsApi } from "@/lib/indicators-api";
import { formatPeriod } from "@/lib/indicators-format";
import type { CatalogItem, IndicatorTheme, PillarSlug } from "@/types/indicators";
import { BrandSpinner } from "@/components/ui/brand-loader";
import { ErrorNotice } from "@/components/ui/notice";

/** Année lue dans l'adresse ; ignorée si elle n'a pas de sens. */
function yearParam(value: string | null): number | undefined {
  const y = Number(value);
  return Number.isInteger(y) && y >= 1900 && y <= 2100 ? y : undefined;
}

const PILLAR_ORDER: PillarSlug[] = ["acces", "prix-qualite", "infrastructures", "securite", "marche"];

export default function ExplorerPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Explorer />
    </Suspense>
  );
}

function Explorer() {
  const t = useTranslations("indicators");
  const tO = useTranslations("overview");
  const router = useRouter();
  const params = useSearchParams();
  const theme = params.get("theme") ?? "";
  const metric = params.get("metric") ?? "";
  const from = yearParam(params.get("from"));
  const to = yearParam(params.get("to"));

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  const themes = useThemes();
  const catalog = useCatalog(debounced ? undefined : theme || undefined, debounced || undefined);

  // pas de liste de l'ancien thème pendant le chargement du nouveau
  const items = catalog.loading ? [] : (catalog.data ?? []);

  const update = (next: Record<string, string | number | undefined>) => {
    const q: Record<string, string> = {};
    const merged = { theme, metric, from, to, ...next };
    Object.entries(merged).forEach(([k, v]) => {
      if (v !== undefined && v !== "") q[k] = String(v);
    });
    router.replace({ pathname: "/indicateurs/explorer", query: q }, { scroll: false });
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Link href="/indicateurs" className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-primary">
          <ArrowLeft className="w-4 h-4" aria-hidden />
          {t("backToOverview")}
        </Link>
        <label className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
          <span className="sr-only">{t("search")}</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("search")}
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-card shadow-card text-sm text-text-primary dark:text-white placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Navigation thèmes / indicateurs */}
        <nav className="lg:col-span-4 xl:col-span-3 bg-card rounded-xl shadow-card p-3 lg:sticky lg:top-4 max-h-[calc(100vh-8rem)] overflow-y-auto" aria-label={t("themes")}>
          {debounced ? (
            <MetricList items={items} loading={catalog.loading} failed={catalog.error} onRetry={catalog.retry} selected={metric} onSelect={(m) => update({ metric: m.slug, theme: m.theme?.slug, from: undefined, to: undefined })} showTheme />
          ) : (
            <div className="space-y-4">
              {themes.loading && !themes.data && <Spinner small />}
              {themes.error && <ErrorNotice onRetry={themes.retry}>{t("error")}</ErrorNotice>}
              {PILLAR_ORDER.map((p) => {
                const list = (themes.data ?? []).filter((th) => th.pillar === p);
                if (!list.length) return null;
                return (
                  <div key={p}>
                    <p className="px-3 pb-1 text-[11px] uppercase tracking-wide font-semibold text-text-secondary dark:text-gray-400">
                      {tO(`pillars.${p}.name`)}
                    </p>
                    {renderThemes(list)}
                  </div>
                );
              })}
            </div>
          )}
        </nav>

        {/* Indicateur sélectionné */}
        <section className="lg:col-span-8 xl:col-span-9">
          {metric ? (
            <MetricPanel key={metric} slug={metric} from={from} to={to} onPeriod={(f, tt) => update({ from: f, to: tt })} />
          ) : (
            <div className="bg-card rounded-xl shadow-card p-10 text-center text-text-secondary">{t("selectIndicator")}</div>
          )}
        </section>
      </div>
    </div>
  );

  function renderThemes(list: IndicatorTheme[]) {
    return (
            <ul className="space-y-1">
              {list.map((th) => {
                const open = th.slug === theme;
                return (
                  <li key={th.slug}>
                    <button
                      onClick={() => update({ theme: open ? "" : th.slug, metric: open ? metric : "" })}
                      aria-expanded={open}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-sm cursor-pointer transition-colors",
                        open ? "bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white shadow-md" : "text-text-primary dark:text-gray-200 hover:bg-background",
                      )}
                    >
                      <span className="font-medium">{th.name}</span>
                      <span className={cn("text-xs shrink-0", open ? "text-white/80" : "text-text-secondary")}>{th.metrics}</span>
                    </button>
                    {open && (
                      <div className="pl-2 pt-1">
                        <MetricList items={items} loading={catalog.loading} failed={catalog.error} onRetry={catalog.retry} selected={metric} onSelect={(m) => update({ metric: m.slug, from: undefined, to: undefined })} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
    );
  }
}

function MetricList({ items, loading, failed, onRetry, selected, onSelect, showTheme = false }: {
  items: CatalogItem[]; loading: boolean; failed: boolean; onRetry: () => void; selected: string; onSelect: (m: CatalogItem) => void; showTheme?: boolean;
}) {
  const t = useTranslations("indicators");
  if (loading && !items.length) return <Spinner small />;
  if (failed) return <ErrorNotice onRetry={onRetry}>{t("error")}</ErrorNotice>;
  if (!items.length) return <p className="px-3 py-2 text-sm text-text-secondary">{t("noResult")}</p>;
  // dans un thème : indicateurs principaux d'abord, puis les sous-groupes repliés (« Par opérateur »…)
  const main = showTheme ? items : items.filter((m) => !m.group);
  const groups = showTheme ? [] : Array.from(new Set(items.filter((m) => m.group).map((m) => m.group)));
  return (
    <div className="space-y-1">
      <Items items={main} selected={selected} onSelect={onSelect} showTheme={showTheme} />
      {groups.map((g) => {
        const list = items.filter((m) => m.group === g);
        return (
          <details key={g} open={list.some((m) => m.slug === selected)} className="group/g">
            <summary className="list-none cursor-pointer flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold text-text-secondary dark:text-gray-400 hover:bg-background">
              <ChevronRight className="w-3.5 h-3.5 shrink-0 transition-transform group-open/g:rotate-90" aria-hidden />
              <span className="flex-1">{g}</span>
              <span>{list.length}</span>
            </summary>
            <div className="pl-3">
              <Items items={list} selected={selected} onSelect={onSelect} />
            </div>
          </details>
        );
      })}
    </div>
  );
}

function Items({ items, selected, onSelect, showTheme = false }: {
  items: CatalogItem[]; selected: string; onSelect: (m: CatalogItem) => void; showTheme?: boolean;
}) {
  return (
    <ul className="space-y-0.5">
      {items.map((m) => (
        <li key={m.slug}>
          <button
            onClick={() => onSelect(m)}
            aria-current={m.slug === selected}
            className={cn(
              "w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-left text-sm cursor-pointer transition-colors",
              m.slug === selected ? "bg-primary/10 text-primary font-medium" : "text-text-primary dark:text-gray-300 hover:bg-background",
            )}
          >
            <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" aria-hidden />
            <span className="flex-1 leading-snug">
              {m.name}
              {showTheme && m.theme && <span className="block text-xs text-text-secondary">{m.theme.name}</span>}
            </span>
            {m.first_year && (
              <span className="text-[11px] text-text-secondary shrink-0">
                {m.first_year === m.last_year ? m.first_year : `${m.first_year}–${m.last_year}`}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

function MetricPanel({ slug, from, to, onPeriod }: { slug: string; from?: number; to?: number; onPeriod: (f?: number, t?: number) => void }) {
  const t = useTranslations("indicators");
  const locale = useLocale();
  const full = useSeries([slug]); // toute la période : bornes du sélecteur
  const ranged = useSeries([slug], from, to);
  const series = (from || to ? ranged.data : full.data)?.series[0];
  const years = useMemo(() => Array.from(new Set((full.data?.series[0]?.points ?? []).map((p) => p.year))).sort((a, b) => a - b), [full.data]);

  if (full.loading && !full.data) return <div className="bg-card rounded-xl shadow-card"><Spinner /></div>;
  if (full.error) return <ErrorNotice onRetry={full.retry}>{t("error")}</ErrorNotice>;
  if (!full.data?.series.length) return <div className="bg-card rounded-xl shadow-card p-10 text-center">{t("noResult")}</div>;
  const meta = full.data.series[0];
  // une période venue de l'adresse peut dépasser celle de l'indicateur
  const clamp = (y: number) => Math.min(years[years.length - 1], Math.max(years[0], y));
  const near = (y: number) => years.find((v) => v >= clamp(y)) ?? years[0];
  const last = meta.points[meta.points.length - 1];
  // l'état se juge sur la valeur « titre » : sans dimension, ou la dimension désignée (ex. IRI « Indice global »)
  const headline = meta.points.filter((p) => p.dimension === (meta.headline_dimension || "")).at(-1);
  const status = meta.health && headline ? healthOf(meta.health, headline.value) : null;

  return (
    <article className="bg-card rounded-xl shadow-card p-4 sm:p-6 space-y-5">
      <header className="space-y-2">
        {meta.theme && <p className="text-xs uppercase tracking-wide font-semibold text-primary">{meta.theme.name}</p>}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-lg sm:text-2xl font-medium text-text-primary dark:text-white">{meta.name}</h2>
          {meta.health && <HealthBadge status={status} />}
        </div>
        {meta.description && <p className="text-sm text-text-secondary dark:text-gray-400 max-w-3xl">{meta.description}</p>}
      </header>

      <div className="flex flex-wrap items-end justify-between gap-3">
        {years.length > 1 ? (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-text-secondary">{t("period")}</span>
            <YearBound label={t("from")} years={years.filter((y) => to === undefined || y <= near(to))} value={near(from ?? years[0])} onChange={(y) => onPeriod(y === years[0] ? undefined : y, to)} />
            <span className="text-text-secondary">→</span>
            <YearBound label={t("to")} years={years.filter((y) => from === undefined || y >= near(from))} value={near(to ?? years[years.length - 1])} onChange={(y) => onPeriod(from, y === years[years.length - 1] ? undefined : y)} />
            {(from || to) && (
              <button onClick={() => onPeriod(undefined, undefined)} className="text-xs text-primary hover:underline cursor-pointer ml-1">
                {t("allPeriod")}
              </button>
            )}
          </div>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1.5">
          <Download className="w-4 h-4 text-text-secondary" aria-hidden />
          <span className="text-sm text-text-secondary mr-1">{t("download")}</span>
          {(["csv", "xlsx", "json"] as const).map((f) => (
            <a
              key={f}
              href={indicatorsApi.exportUrl({ metrics: [slug], from, to, format: f })}
              className="px-2.5 py-1 rounded-md bg-background text-xs font-semibold text-text-secondary hover:text-primary uppercase"
            >
              {f === "xlsx" ? "Excel" : f}
            </a>
          ))}
        </div>
      </div>

      {ranged.loading && (from || to) && !ranged.data ? <Spinner /> : ranged.error && (from || to) ? <ErrorNotice onRetry={ranged.retry}>{t("error")}</ErrorNotice> : series?.points.length ? <IndicatorChart series={series} /> : <p className="py-16 text-center">{t("noValue")}</p>}

      <footer className="pt-3 border-t border-black/5 dark:border-white/10 text-xs text-text-secondary dark:text-gray-400 space-y-1">
        <p>
          <span className="font-semibold">{t("source")} : </span>
          {safeHref(meta.source_url) ? (
            <a href={safeHref(meta.source_url)} target="_blank" rel="noopener noreferrer" className="hover:text-primary inline-flex items-center gap-1">
              {meta.source}
              <ExternalLink className="w-3 h-3" aria-hidden />
            </a>
          ) : (
            meta.source || "—"
          )}
        </p>
        {meta.unit && (
          <p>
            <span className="font-semibold">{t("unit")} : </span>
            {meta.unit}
          </p>
        )}
        {last && (
          <p>
            <span className="font-semibold">{t("lastValue")} : </span>
            {formatPeriod(last.period, locale)}
          </p>
        )}
      </footer>
    </article>
  );
}

function healthOf(h: NonNullable<CatalogItem["health"]>, v: number) {
  if (h.good === null || h.fair === null) return null;
  if (h.higher_is_better) return v >= h.good ? "good" : v >= h.fair ? "fair" : "poor";
  return v <= h.good ? "good" : v <= h.fair ? "fair" : "poor";
}

function YearBound({ label, years, value, onChange }: { label: string; years: number[]; value: number; onChange: (y: number) => void }) {
  return (
    <label className="inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="px-2 py-1 rounded-md bg-background text-sm font-semibold text-text-secondary dark:text-white focus:outline-none cursor-pointer"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </label>
  );
}

function Spinner({ small = false }: { small?: boolean }) {
  return (
    <div className={cn("flex items-center justify-center text-text-secondary", small ? "py-3" : "py-16")}>
      <BrandSpinner size={small ? "xs" : "md"} />
    </div>
  );
}
