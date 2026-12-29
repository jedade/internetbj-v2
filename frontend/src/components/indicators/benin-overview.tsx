"use client";

import { useLocale, useTranslations } from "next-intl";
import { Activity, ArrowRight, Gauge, Network, ShieldCheck, Smartphone, Users } from "lucide-react";
import { IllustratedTile } from "@/components/ui/illustrated-tile";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useOverview } from "@/hooks/use-indicators";
import { formatParts, formatPeriod } from "@/lib/indicators-format";
import type { Overview, OverviewPillar, PillarSlug, SnapshotItem } from "@/types/indicators";
import { HealthBadge } from "./health-badge";
import { STATUS } from "./palette";
import { BrandSpinner } from "@/components/ui/brand-loader";
import { ErrorNotice } from "@/components/ui/notice";

const ICONS: Record<PillarSlug, typeof Users> = {
  acces: Users,
  "prix-qualite": Gauge,
  infrastructures: Network,
  securite: ShieldCheck,
  marche: Smartphone,
};
// unités gardées dans la phrase ; pour les comptages (« personnes », « comptes »…) le nom suit déjà dans le texte
const UNIT_IN_TEXT = new Set(["%", "Mbit/s", "Gbit/s", "/ 100"]);

/**
 * « Le Bénin en bref » : l'état global et une phrase par grand domaine, rédigée à partir
 * des derniers chiffres publiés. Le détail reste dans l'explorateur des indicateurs.
 */
export function BeninOverview({ year, className }: { year?: number | null; className?: string }) {
  const t = useTranslations("overview");
  const { data, loading, retry } = useOverview(year);

  return (
    <section aria-labelledby="overview-title" className={cn("space-y-3", className)}>
      <div>
        <h2 id="overview-title" className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">
          {t("title")} {year ? `· ${year}` : ""}
        </h2>
        <p className="text-sm text-text-secondary dark:text-gray-400 mt-0.5">{t("subtitle")}</p>
      </div>
      {loading && !data ? (
        <div className="bg-card rounded-xl shadow-card flex justify-center py-12">
          <BrandSpinner size="md" />
        </div>
      ) : !data ? (
        <ErrorNotice onRetry={retry} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
          <GlobalTile data={data} />
          {data.pillars.map((p) => (
            <PillarTile key={p.slug} pillar={p} />
          ))}
        </div>
      )}
    </section>
  );
}

function GlobalTile({ data }: { data: Overview }) {
  const t = useTranslations("overview");
  const total = data.counts.good + data.counts.fair + data.counts.poor;
  return (
    <IllustratedTile
      title={t("global")}
      icon={Activity}
      badge={<HealthBadge status={data.status} unknownLabel={t("notRated")} />}
      value={data.score !== null ? <span className="font-bold tabular-nums">{t("score", { score: data.score })}</span> : "—"}
      description={
        total > 0 && (
          <>
            <span className="flex h-2.5 rounded-full overflow-hidden gap-0.5 mb-2" aria-hidden>
              {(["good", "fair", "poor"] as const).map((k) => (
                <span key={k} style={{ width: `${(data.counts[k] / total) * 100}%`, background: STATUS[k].color }} />
              ))}
            </span>
            {t("counts", { ...data.counts })}
          </>
        )
      }
      footer={<p className="text-[11px] text-text-secondary dark:text-gray-400 leading-snug">{t("footnote")}</p>}
    />
  );
}

function PillarTile({ pillar }: { pillar: OverviewPillar }) {
  const t = useTranslations("overview");
  const locale = useLocale();
  const Icon = ICONS[pillar.slug] ?? Users;
  const name = t.has(`pillars.${pillar.slug}.name`) ? t(`pillars.${pillar.slug}.name`) : pillar.name;
  const values = Object.fromEntries(pillar.key_metrics.map((m) => [m.slug, keyValue(m, locale)]));
  const summaryKey = `summary.${pillar.slug}`;
  const firstTheme = pillar.themes[0]?.slug;
  // période de chaque chiffre, au survol de la phrase
  const periods = pillar.key_metrics
    .filter((m) => m.latest)
    .map((m) => `${m.name} : ${formatPeriod(m.latest!.period, locale)}`)
    .join("\n");

  return (
    <IllustratedTile
      title={<span className="font-medium">{name}</span>}
      icon={Icon}
      badge={<HealthBadge status={pillar.status} unknownLabel={t("notRated")} />}
      description={
        <span className="block text-text-primary/85 dark:text-gray-300" title={periods}>
          {t.has(summaryKey) ? t(summaryKey, withDefaults(t.raw(summaryKey) as string, values)) : pillar.description}
        </span>
      }
      footer={
        firstTheme && (
          <Link
            href={{ pathname: "/indicateurs/explorer", query: { theme: firstTheme } }}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            {t("details")} · {t("themesCount", { count: pillar.themes.length })}
            <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          </Link>
        )
      }
    />
  );
}

function keyValue(m: SnapshotItem, locale: string): string {
  if (!m.latest) return "—";
  const p = formatParts(m.latest.value, m.unit, locale);
  // espace insécable : le nombre et son unité ne sont jamais coupés en fin de ligne
  return UNIT_IN_TEXT.has(p.unit) ? `${p.num} ${p.unit}` : p.num;
}

/** Remplit par « — » les chiffres absents, pour qu'une phrase ne casse jamais. */
function withDefaults(template: string, values: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const [, key] of template.matchAll(/\{(\w+)\}/g)) out[key] = values[key] ?? "—";
  return out;
}
