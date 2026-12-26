"use client";

import { useLocale, useTranslations } from "next-intl";
import { CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { Link } from "@/i18n/routing";
import { formatFull, formatPeriod } from "@/lib/indicators-format";
import type { HealthItem, HealthReport } from "@/types/indicators";
import { HealthBadge } from "./health-badge";
import { STATUS } from "./palette";

export function HealthPanel({ report }: { report: HealthReport }) {
  const t = useTranslations("indicators.health");
  const locale = useLocale();
  const groups = new Map<string, HealthItem[]>();
  report.items.forEach((it) => {
    const k = it.theme?.name ?? "—";
    groups.set(k, [...(groups.get(k) ?? []), it]);
  });
  const total = report.counts.good + report.counts.fair + report.counts.poor;
  const tiles = [
    { key: "good" as const, Icon: CheckCircle2 },
    { key: "fair" as const, Icon: MinusCircle },
    { key: "poor" as const, Icon: XCircle },
  ];

  return (
    <section className="bg-card rounded-xl p-4 sm:p-6 shadow-card space-y-5">
      <div>
        <h2 className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">{t("title")}</h2>
        <p className="text-sm text-text-secondary dark:text-gray-400 mt-1">{t("intro")}</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {tiles.map(({ key, Icon }) => (
          <div key={key} className="rounded-xl bg-background p-3 sm:p-4 flex items-center gap-3">
            <Icon className="w-7 h-7 shrink-0" style={{ color: STATUS[key].color }} aria-hidden />
            <div>
              <p className="text-2xl font-bold text-text-secondary dark:text-white leading-none">{report.counts[key]}</p>
              <p className="text-xs sm:text-sm text-text-secondary dark:text-gray-400">{t(key)}</p>
            </div>
          </div>
        ))}
      </div>

      {/* barre de répartition, avec les mêmes libellés que les tuiles */}
      {total > 0 && (
        <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5" aria-hidden>
          {tiles.map(({ key }) => (
            <span key={key} style={{ width: `${(report.counts[key] / total) * 100}%`, background: STATUS[key].color }} />
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-text-secondary dark:text-gray-400">
              <th className="font-semibold py-2 pr-3">{t("indicator")}</th>
              <th className="font-semibold py-2 px-3 text-right">{/* valeur */}</th>
              <th className="font-semibold py-2 px-3 hidden md:table-cell">{t("reference")}</th>
              <th className="font-semibold py-2 pl-3">{t("status")}</th>
            </tr>
          </thead>
          {Array.from(groups.entries()).map(([theme, items]) => (
            <tbody key={theme}>
              <tr>
                <td colSpan={4} className="pt-4 pb-1 text-xs uppercase tracking-wide font-semibold text-primary">
                  {theme}
                </td>
              </tr>
              {items.map((it) => (
                <tr key={it.slug} className="border-t border-black/5 dark:border-white/10">
                  <td className="py-2 pr-3">
                    <Link
                      href={{ pathname: "/indicateurs/explorer", query: { theme: it.theme?.slug ?? "", metric: it.slug } }}
                      className="text-text-primary dark:text-gray-200 hover:text-primary"
                    >
                      {it.name}
                    </Link>
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap tabular-nums text-text-primary dark:text-gray-200">
                    {it.latest ? formatFull(it.latest.value, it.unit, locale) : "—"}
                    {it.latest && <span className="block text-xs text-text-secondary">{formatPeriod(it.latest.period, locale)}</span>}
                  </td>
                  <td className="py-2 px-3 text-text-secondary dark:text-gray-400 hidden md:table-cell">
                    {it.health?.reference ||
                      (it.health && it.health.good !== null && it.health.fair !== null
                        ? t(it.health.higher_is_better ? "rule" : "ruleLower", { good: it.health.good, fair: it.health.fair })
                        : "")}
                  </td>
                  <td className="py-2 pl-3">
                    <HealthBadge status={it.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}
