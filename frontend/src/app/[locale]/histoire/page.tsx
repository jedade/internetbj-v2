"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, BookOpen, ExternalLink, Star } from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";
import { Link } from "@/i18n/routing";
import { cn, safeHref } from "@/lib/utils";
import { useMilestones, useSeries } from "@/hooks/use-indicators";
import { MilestoneCurve } from "@/components/indicators/milestone-curve";
import { useDark } from "@/components/indicators/indicator-chart";
import { seriesColors } from "@/components/indicators/palette";
import type { Milestone } from "@/types/indicators";
import { BrandSpinner } from "@/components/ui/brand-loader";

const BOOK_URL = "https://isoc.bj/internetbj/get-book/";
const CURVE_METRIC = "wb_users";

export default function HistoirePage() {
  const t = useTranslations("timeline");
  const locale = useLocale();
  const dark = useDark();
  const { data, loading, error } = useMilestones();
  const curve = useSeries([CURVE_METRIC]);
  const [category, setCategory] = useState<string>("");
  const [onlyHighlights, setOnlyHighlights] = useState(false);

  const categories = useMemo(() => data?.categories ?? [], [data]);
  const all = useMemo(() => data?.items ?? [], [data]);
  // une couleur par catégorie, dans l'ordre fixe de la palette (jamais recyclée)
  const colorOf = useMemo(() => {
    const palette = seriesColors(dark);
    const map = new Map(categories.map((c, i) => [c.slug, palette[i % palette.length]]));
    return (slug: string) => map.get(slug) ?? palette[0];
  }, [categories, dark]);
  const catLabel = (slug: string, fallback: string) => (t.has(`categories.${slug}`) ? t(`categories.${slug}`) : fallback);

  const items = all.filter((m) => (!category || m.category.slug === category) && (!onlyHighlights || m.highlight));
  const decades = useMemo(() => {
    const groups = new Map<number, Milestone[]>();
    items.forEach((m) => {
      const d = Math.floor(m.year / 10) * 10;
      groups.set(d, [...(groups.get(d) ?? []), m]);
    });
    return Array.from(groups.entries());
  }, [items]);

  const first = all[0]?.year;
  const last = all[all.length - 1]?.year;
  const stats = [
    { value: all.length, label: t("stats.milestones") },
    { value: all.filter((m) => m.highlight).length, label: t("stats.highlights") },
    { value: first && last ? last - first + 1 : "–", label: t("stats.years") },
  ];

  return (
    <MainLayout title={t("title")}>
      <div className="space-y-4 sm:space-y-6 animate-fade-in">
        {/* Introduction */}
        <section className="bg-card rounded-xl p-4 sm:p-6 shadow-card flex flex-col lg:flex-row lg:items-center gap-5 lg:gap-8">
          <div className="flex-1 space-y-3">
            <p className="text-base sm:text-lg text-text-primary dark:text-gray-200">{t("intro")}</p>
            <a
              href={BOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
            >
              <BookOpen className="w-4 h-4" aria-hidden />
              {t("book")}
              <ExternalLink className="w-3.5 h-3.5" aria-hidden />
            </a>
          </div>
          <dl className="grid grid-cols-3 gap-3 lg:w-[420px]">
            {stats.map((s) => (
              <div key={s.label} className="rounded-xl bg-background p-3 text-center">
                <dd className="text-2xl sm:text-3xl font-bold text-text-secondary dark:text-white tabular-nums">{s.value}</dd>
                <dt className="text-xs sm:text-sm text-text-secondary dark:text-gray-400">{s.label}</dt>
              </div>
            ))}
          </dl>
        </section>

        {/* Courbe + temps forts */}
        {curve.data?.series[0] && all.length > 0 && (
          <section className="bg-card rounded-xl p-4 sm:p-6 shadow-card" aria-labelledby="curve-title">
            <h2 id="curve-title" className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">
              {t("curve.title")}
            </h2>
            <p className="text-sm text-text-secondary dark:text-gray-400 mt-1 mb-4">{t("curve.caption")}</p>
            <MilestoneCurve series={curve.data.series[0]} milestones={all.filter((m) => m.highlight)} />
            <p className="mt-2 text-xs text-text-secondary dark:text-gray-400">
              {t("source")} : {curve.data.series[0].source}
            </p>
          </section>
        )}

        {/* Filtres */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("filters.label")}>
          <Chip active={!category} onClick={() => setCategory("")}>
            {t("filters.all")}
          </Chip>
          {categories.map((c) => (
            <Chip key={c.slug} active={category === c.slug} onClick={() => setCategory(category === c.slug ? "" : c.slug)}>
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colorOf(c.slug) }} aria-hidden />
              {catLabel(c.slug, c.name)}
            </Chip>
          ))}
          <span className="hidden sm:block w-px h-6 bg-black/10 dark:bg-white/15 mx-1" aria-hidden />
          <Chip active={onlyHighlights} onClick={() => setOnlyHighlights((v) => !v)}>
            <Star className={cn("w-3.5 h-3.5", onlyHighlights && "fill-current")} aria-hidden />
            {t("filters.highlights")}
          </Chip>
          <span className="ml-auto text-sm text-text-secondary dark:text-gray-400" aria-live="polite">
            {t("count", { count: items.length })}
          </span>
        </div>

        {/* Frise */}
        {loading && !data ? (
          <div className="flex justify-center py-16">
            <BrandSpinner size="md" />
          </div>
        ) : error ? (
          <p className="bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 p-4 text-red-700 dark:text-red-300">{t("error")}</p>
        ) : items.length === 0 ? (
          <p className="py-16 text-center text-text-secondary">{t("empty")}</p>
        ) : (
          <div className="space-y-6">
            {decades.map(([decade, list]) => (
              <section key={decade} aria-labelledby={`decade-${decade}`} className="bg-card rounded-xl p-4 sm:p-6 shadow-card">
                <h2 id={`decade-${decade}`} className="text-lg sm:text-xl font-semibold text-primary mb-4">
                  {t("decade", { decade })}
                </h2>
                <ol className="relative border-l-2 border-black/10 dark:border-white/10 ml-2 space-y-6">
                  {list.map((m) => (
                    <MilestoneItem
                      key={m.id}
                      m={m}
                      color={colorOf(m.category.slug)}
                      category={catLabel(m.category.slug, m.category.name)}
                      dateLabel={formatMilestoneDate(m, locale)}
                    />
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>
    </MainLayout>
  );
}

function MilestoneItem({ m, color, category, dateLabel }: { m: Milestone; color: string; category: string; dateLabel: string }) {
  const t = useTranslations("timeline");
  const sources = m.sources.split(/\s*;\s*/).filter(Boolean);
  return (
    <li id={`jalon-${m.id}`} className="relative pl-6 sm:pl-8">
      {/* repère sur la frise : plus grand pour un temps fort */}
      <span
        className={cn(
          "absolute top-1 rounded-full ring-4 ring-card",
          m.highlight ? "-left-[10px] w-[18px] h-[18px]" : "-left-[7px] w-3 h-3",
        )}
        style={{ background: color }}
        aria-hidden
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <time dateTime={m.date} className="font-semibold text-text-secondary dark:text-white tabular-nums">
          {dateLabel}
        </time>
        <span className="text-text-secondary dark:text-gray-400">{category}</span>
        {m.highlight && (
          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-xs font-medium">
            <Star className="w-3 h-3 fill-current" aria-hidden />
            {t("highlight")}
          </span>
        )}
      </div>
      <h3 className={cn("mt-1 text-text-primary dark:text-white", m.highlight ? "text-lg font-semibold" : "text-base font-medium")}>
        {m.title}
      </h3>
      <p className="mt-1 text-sm text-text-primary/80 dark:text-gray-300 leading-relaxed">{m.description}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary dark:text-gray-400">
        <span>
          {sources.length > 1 ? t("sources") : t("source")} :{" "}
          {safeHref(m.source_url) ? (
            <a href={safeHref(m.source_url)} target="_blank" rel="noopener noreferrer" className="hover:text-primary underline-offset-2 hover:underline">
              {sources.join(" · ")}
            </a>
          ) : (
            sources.join(" · ")
          )}
        </span>
        {m.metric && (
          <Link
            href={{ pathname: "/indicateurs/explorer", query: { theme: m.metric.theme, metric: m.metric.slug } }}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            {t("seeIndicator")}
            <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          </Link>
        )}
      </div>
    </li>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm cursor-pointer transition-colors",
        active
          ? "bg-primary text-white shadow-md"
          : "bg-card text-text-primary dark:text-gray-200 shadow-card hover:bg-background",
      )}
    >
      {children}
    </button>
  );
}

function formatMilestoneDate(m: Milestone, locale: string) {
  if (!m.month) return String(m.year);
  return new Date(m.year, m.month - 1, 1).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", { month: "long", year: "numeric" });
}
