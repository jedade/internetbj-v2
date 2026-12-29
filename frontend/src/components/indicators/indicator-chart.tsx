"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Table2 } from "lucide-react";
import { useDark } from "@/hooks/use-theme-dark";
import { cn } from "@/lib/utils";
import { formatAxis, formatFull, formatPeriod } from "@/lib/indicators-format";
import type { Series, SeriesPoint } from "@/types/indicators";
import { AXIS, GRID, MAX_SERIES, seriesColors } from "./palette";

const SINGLE = "__valeur__";
const MAX_BARS = 30;

type Mode = "time" | "byDimension" | "kpi" | "table";

export function IndicatorChart({ series, height = 340 }: { series: Series; height?: number }) {
  const t = useTranslations("indicators");
  const locale = useLocale();
  const dark = useDark();
  const colors = seriesColors(dark);
  const [view, setView] = useState<"chart" | "table">("chart");

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const model = useMemo(() => buildModel(series), [series, locale]);
  const mode: Mode =
    series.chart_type === "table" ? "table" : model.points.length <= 1 || series.chart_type === "kpi" ? "kpi" : model.mode;

  if (!model.points.length) {
    return <p className="py-16 text-center text-text-secondary">{t("noResult")}</p>;
  }

  const showTable = view === "table" || mode === "table";
  const axisTick = { fontSize: 12, fill: AXIS, fontFamily: "SF UI Display" };
  const grid = <CartesianGrid strokeDasharray="3 3" stroke={dark ? GRID.dark : GRID.light} vertical={false} />;
  const tooltip = (
    <Tooltip
      formatter={(v, name) => [formatFull(Number(v), series.unit, locale), name === SINGLE ? series.name : String(name)]}
      labelFormatter={(l) => String(l)}
      contentStyle={{
        borderRadius: 12,
        border: "none",
        boxShadow: "0 4px 6px -1px rgba(0,0,0,.12)",
        background: dark ? "#191D23" : "#fff",
        color: dark ? "#fff" : "#3d3d3d",
      }}
    />
  );
  const multi = model.keys.length > 1;
  const legend = multi ? <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" /> : null;
  const yScale = model.log ? "log" : "auto";
  // Séries annuelles : vrai axe du temps (1995, 1998, 2020… espacées selon les années écoulées)
  const timeAxis = model.numericX ? (
    <XAxis
      dataKey="x"
      type="number"
      domain={["dataMin", "dataMax"]}
      allowDecimals={false}
      tick={axisTick}
      axisLine={false}
      tickLine={false}
      tickFormatter={(v) => String(v)}
    />
  ) : (
    <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
  );

  return (
    <div>
      {mode !== "table" && mode !== "kpi" && (
        <div className="flex justify-end mb-2">
          <div className="inline-flex rounded-lg bg-background p-1" role="group" aria-label={t("display")}>
            {(["chart", "table"] as const).map((v) => {
              const Icon = v === "chart" ? BarChart3 : Table2;
              return (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors",
                    view === v ? "bg-card shadow-card text-primary" : "text-text-secondary hover:text-text-primary",
                  )}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden />
                  {t(v)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {showTable ? (
        <DataTable series={series} points={model.points} />
      ) : mode === "kpi" ? (
        <KpiView series={series} point={headlinePoint(series, model.points)} />
      ) : mode === "byDimension" ? (
        <>
          {model.note && <p className="text-xs text-text-secondary mb-2">{t("tooMany", { count: model.dimCount })}</p>}
          <div style={{ height: Math.max(180, model.rows.length * 26 + 40) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={model.rows} layout="vertical" margin={{ top: 4, right: 32, left: 8, bottom: 4 }}>
                {grid}
                <XAxis type="number" tick={axisTick} axisLine={false} tickLine={false} tickFormatter={(v) => formatAxis(v, series.unit, locale)} />
                <YAxis type="category" dataKey="label" width={190} tick={{ ...axisTick, fontSize: 11 }} axisLine={false} tickLine={false} />
                {tooltip}
                <Bar dataKey={SINGLE} name={series.name} fill={colors[0]} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-text-secondary mt-2">{formatPeriod(model.lastPeriod, locale)}</p>
        </>
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            {series.chart_type === "bar" || series.chart_type === "stacked" ? (
              <BarChart data={model.rows} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
                {grid}
                <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
                <YAxis tick={axisTick} axisLine={false} tickLine={false} width={64} tickFormatter={(v) => formatAxis(v, series.unit, locale)} />
                {tooltip}
                {legend}
                {model.keys.map((k, i) => (
                  <Bar
                    key={k}
                    dataKey={k}
                    name={k === SINGLE ? series.name : k}
                    fill={colors[i % colors.length]}
                    stackId={series.chart_type === "stacked" ? "s" : undefined}
                    radius={series.chart_type === "stacked" && i < model.keys.length - 1 ? 0 : [4, 4, 0, 0]}
                    maxBarSize={44}
                    stroke={dark ? "#191D23" : "#fff"}
                    strokeWidth={series.chart_type === "stacked" ? 1 : 0}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            ) : series.chart_type === "area" ? (
              <AreaChart data={model.rows} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
                {grid}
                {timeAxis}
                <YAxis tick={axisTick} axisLine={false} tickLine={false} width={64} tickFormatter={(v) => formatAxis(v, series.unit, locale)} />
                {tooltip}
                {legend}
                {model.keys.map((k, i) => (
                  <Area key={k} dataKey={k} name={k === SINGLE ? series.name : k} stroke={colors[i]} fill={colors[i]} fillOpacity={0.15} strokeWidth={2} connectNulls isAnimationActive={false} />
                ))}
              </AreaChart>
            ) : (
              <LineChart data={model.rows} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
                {grid}
                {timeAxis}
                <YAxis
                  tick={axisTick}
                  axisLine={false}
                  tickLine={false}
                  width={64}
                  scale={yScale}
                  domain={model.log ? ["auto", "auto"] : [0, "auto"]}
                  allowDataOverflow={false}
                  tickFormatter={(v) => formatAxis(v, series.unit, locale)}
                />
                {tooltip}
                {legend}
                {model.keys.map((k, i) => (
                  <Line
                    key={k}
                    dataKey={k}
                    name={k === SINGLE ? series.name : k}
                    stroke={colors[i % colors.length]}
                    strokeWidth={2}
                    dot={model.rows.length <= 24 ? { r: 3, strokeWidth: 0, fill: colors[i % colors.length] } : false}
                    activeDot={{ r: 5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
          {model.log && <p className="text-xs text-text-secondary mt-1">{t("logScale")}</p>}
        </div>
      )}
    </div>
  );

  function buildModel(s: Series) {
    const points = [...s.points].sort((a, b) => a.date.localeCompare(b.date) || a.dimension.localeCompare(b.dimension));
    const dims: string[] = [];
    points.forEach((p) => {
      if (!dims.includes(p.dimension)) dims.push(p.dimension);
    });
    if (s.headline_dimension && dims.includes(s.headline_dimension)) {
      dims.splice(dims.indexOf(s.headline_dimension), 1);
      dims.unshift(s.headline_dimension);
    }
    const periods = Array.from(new Set(points.map((p) => p.period)));
    const lastPeriod = periods[periods.length - 1] ?? "";
    const hasDims = dims.length > 1 || (dims.length === 1 && dims[0] !== "");

    // Beaucoup de composants, ou une seule période : barres horizontales de la dernière période
    if (hasDims && (periods.length === 1 || dims.length > MAX_SERIES || s.chart_type === "pie")) {
      const latest = points.filter((p) => p.period === lastPeriod).sort((a, b) => b.value - a.value);
      const rows = latest.slice(0, MAX_BARS).map((p) => ({ label: p.dimension || s.name, [SINGLE]: p.value }));
      return { mode: "byDimension" as Mode, points, rows, keys: [SINGLE], lastPeriod, log: false, note: dims.length > MAX_SERIES, dimCount: dims.length, numericX: false };
    }

    const keys = hasDims ? dims.map((d) => d || s.name) : [SINGLE];
    const byPeriod = new Map<string, Record<string, number | string>>();
    points.forEach((p: SeriesPoint) => {
      const row = byPeriod.get(p.period) ?? { label: formatPeriod(p.period, locale), x: p.year };
      row[hasDims ? p.dimension || s.name : SINGLE] = p.value;
      byPeriod.set(p.period, row);
    });
    const values = points.map((p) => p.value).filter((v) => v > 0);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const log = s.chart_type === "line" && !hasDims && values.length === points.length && min > 0 && max / min > 1e4;
    const numericX = (s.chart_type === "line" || s.chart_type === "area") && points.every((p) => p.frequency === "year");
    return { mode: "time" as Mode, points, rows: Array.from(byPeriod.values()), keys, lastPeriod, log, note: false, dimCount: dims.length, numericX };
  }
}

/** Chiffre à mettre en avant : la dernière valeur de la dimension principale, sinon la dernière tout court. */
function headlinePoint(series: Series, points: SeriesPoint[]): SeriesPoint {
  return points.findLast((p) => p.dimension === (series.headline_dimension || "")) ?? points[points.length - 1];
}

function KpiView({ series, point }: { series: Series; point: SeriesPoint }) {
  const locale = useLocale();
  return (
    <div className="py-10 text-center">
      <p className="text-4xl sm:text-5xl font-bold text-text-secondary dark:text-white">{formatFull(point.value, series.unit, locale)}</p>
      <p className="mt-2 text-sm text-text-secondary">
        {formatPeriod(point.period, locale)}
        {point.dimension ? ` · ${point.dimension}` : ""}
      </p>
      {point.note && <p className="mt-3 text-xs text-text-secondary max-w-xl mx-auto">{point.note}</p>}
    </div>
  );
}

function DataTable({ series, points }: { series: Series; points: SeriesPoint[] }) {
  const t = useTranslations("indicators");
  const locale = useLocale();
  const hasDims = points.some((p) => p.dimension);
  const hasNotes = points.some((p) => p.note);
  const rows = [...points].reverse();
  return (
    <div className="max-h-[420px] overflow-auto rounded-lg border border-black/5 dark:border-white/10">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-background text-text-secondary">
          <tr>
            <th className="text-left font-semibold px-3 py-2">{t("periodCol")}</th>
            {hasDims && <th className="text-left font-semibold px-3 py-2">{series.dimension_label || t("dimension")}</th>}
            <th className="text-right font-semibold px-3 py-2">{t("value")}</th>
            {hasNotes && <th className="text-left font-semibold px-3 py-2">{t("note")}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((p, i) => (
            <tr key={`${p.period}-${p.dimension}-${i}`} className="border-t border-black/5 dark:border-white/10">
              <td className="px-3 py-1.5 text-text-primary dark:text-gray-200 whitespace-nowrap">{formatPeriod(p.period, locale)}</td>
              {hasDims && <td className="px-3 py-1.5 text-text-primary dark:text-gray-200">{p.dimension}</td>}
              <td className="px-3 py-1.5 text-right tabular-nums text-text-primary dark:text-gray-200 whitespace-nowrap">{formatFull(p.value, series.unit, locale)}</td>
              {hasNotes && <td className="px-3 py-1.5 text-xs text-text-secondary">{p.note}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
