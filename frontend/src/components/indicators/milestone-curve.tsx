"use client";

import { useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useDark } from "@/hooks/use-theme-dark";
import { formatAxis, formatFull } from "@/lib/indicators-format";
import type { Milestone, Series } from "@/types/indicators";
import { AXIS, GRID, seriesColors } from "./palette";

type Row = { x: number; v: number; m?: number; titles: string[] };

/**
 * Courbe d'un indicateur annuel (ex. part de la population connectée) avec les temps forts
 * de la frise posés dessus : le survol d'un point affiche les jalons de l'année.
 */
export function MilestoneCurve({ series, milestones, height = 300 }: { series: Series; milestones: Milestone[]; height?: number }) {
  const t = useTranslations("timeline.curve");
  const locale = useLocale();
  const dark = useDark();
  const color = seriesColors(dark)[0];
  const surface = dark ? "#191D23" : "#fff";

  const data = useMemo<Row[]>(() => {
    const byYear = new Map<number, string[]>();
    milestones.forEach((m) => byYear.set(m.year, [...(byYear.get(m.year) ?? []), m.title]));
    return series.points
      .filter((p) => !p.dimension || p.dimension === series.headline_dimension)
      .map((p) => {
        const titles = byYear.get(p.year) ?? [];
        return { x: p.year, v: p.value, m: titles.length ? p.value : undefined, titles };
      });
  }, [series, milestones]);

  if (!data.length) return null;

  return (
    <div style={{ height }} role="img" aria-label={`${series.name} – ${t("caption")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={dark ? GRID.dark : GRID.light} vertical={false} />
          <XAxis
            dataKey="x"
            type="number"
            domain={["dataMin", "dataMax"]}
            allowDecimals={false}
            tick={{ fontSize: 12, fill: AXIS }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 12, fill: AXIS }}
            axisLine={false}
            tickLine={false}
            width={48}
            tickFormatter={(v) => formatAxis(v, series.unit, locale)}
          />
          <Tooltip
            cursor={{ stroke: AXIS, strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              const row = active && payload?.[0]?.payload as Row | undefined;
              if (!row) return null;
              return (
                <div className="rounded-xl shadow-lg px-3 py-2 text-sm max-w-xs bg-white text-[#3d3d3d] dark:bg-[#191D23] dark:text-white">
                  <p className="font-semibold">{row.x}</p>
                  <p className="tabular-nums">
                    {series.name} : {formatFull(row.v, series.unit, locale)}
                  </p>
                  {row.titles.length > 0 && (
                    <ul className="mt-1.5 pt-1.5 border-t border-black/10 dark:border-white/15 space-y-0.5">
                      {row.titles.map((title) => (
                        <li key={title} className="flex gap-1.5">
                          <span className="mt-1.5 w-2 h-2 rounded-full shrink-0" style={{ background: color }} aria-hidden />
                          {title}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            }}
          />
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
          {/* temps forts : points pleins cerclés de la couleur du fond */}
          <Line
            dataKey="m"
            stroke="none"
            isAnimationActive={false}
            dot={{ r: 5, fill: color, stroke: surface, strokeWidth: 2 }}
            activeDot={{ r: 7, fill: color, stroke: surface, strokeWidth: 2 }}
            legendType="none"
            name={t("point")}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
