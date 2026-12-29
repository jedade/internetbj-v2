"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, MapPin } from "lucide-react";
import { Link } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useDark } from "@/hooks/use-theme-dark";
import { OPERATORS } from "@/lib/operators";
import { measuresApi, type CommuneFeature, type CommunesGeo, type MapStats, type MeasureKind } from "@/lib/measures-api";
import { BrandSpinner } from "@/components/ui/brand-loader";
import { ErrorNotice } from "@/components/ui/notice";
import { useAsync } from "@/hooks/use-indicators";

// Rampe séquentielle à une teinte (bleu de la marque), du plus faible au plus fort
const RAMP = {
  light: ["#d7e6ff", "#a9c9ff", "#6ea6ff", "#2f7dff", "#0c4fc4"],
  dark: ["#1d3557", "#23528f", "#2d6fcc", "#4f95ff", "#a6cbff"],
};
const NO_DATA = { light: "#e9ebef", dark: "#2a2f37" };
const SPEED_BINS = [5, 10, 25, 50]; // Mbit/s → 5 classes
const SHARE_BINS = [20, 40, 60, 80]; // %

const KINDS: MeasureKind[] = ["speed", "ipv6", "rpki", "dns"];
const PERIODS = [30, 90, 365, 0];

function binOf(v: number, bins: number[]) {
  const i = bins.findIndex((b) => v < b);
  return i === -1 ? bins.length : i;
}

/** Projection simple (équirectangulaire corrigée de la latitude moyenne) : suffisante pour le Bénin. */
function useProjection(geo: CommunesGeo | null) {
  return useMemo(() => {
    if (!geo) return null;
    let minX = 180, maxX = -180, minY = 90, maxY = -90;
    geo.features.forEach((f) =>
      f.geometry.coordinates[0].forEach(([x, y]) => {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }),
    );
    const k = Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
    const S = 100;
    const project = ([x, y]: [number, number]) => [(x - minX) * k * S, (maxY - y) * S] as const;
    const paths = new Map<string, string>();
    geo.features.forEach((f) => {
      const d = f.geometry.coordinates
        .map((ring) => ring.map((p, i) => `${i ? "L" : "M"}${project(p)[0].toFixed(2)},${project(p)[1].toFixed(2)}`).join("") + "Z")
        .join("");
      paths.set(f.properties.code, d);
    });
    return { width: (maxX - minX) * k * S, height: (maxY - minY) * S, paths, project };
  }, [geo]);
}

export function CommuneMap({ compact = false, onTestHere }: { compact?: boolean; onTestHere?: (c: CommuneFeature["properties"]) => void }) {
  const t = useTranslations("measures.map");
  const tTypes = useTranslations("measures.types.items");
  const locale = useLocale();
  const dark = useDark();
  const [kind, setKind] = useState<MeasureKind>("speed");
  const [days, setDays] = useState(compact ? 365 : 90);
  const [operator, setOperator] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  const shapes = useAsync(() => measuresApi.communes(), "communes");
  const measures = useAsync(() => measuresApi.map({ kind, days, operator }), `map:${kind}:${days}:${operator}`);
  const geo = shapes.data;
  // la mesure change : les anciennes valeurs n'ont plus la même unité
  const data = measures.loading ? null : measures.data;

  const proj = useProjection(geo);
  const ramp = dark ? RAMP.dark : RAMP.light;
  const isSpeed = kind === "speed";
  const valueOf = (s?: MapStats) => (s ? (isSpeed ? s.download_median : s.share_true) : null);
  const fillOf = (code: string) => {
    const s = data?.communes[code];
    const v = valueOf(s);
    if (!s) return dark ? NO_DATA.dark : NO_DATA.light;
    if (v === null || v === undefined) return "url(#few)";
    return ramp[binOf(v, isSpeed ? SPEED_BINS : SHARE_BINS)];
  };
  const fmt = (v?: number | null, unit = "") =>
    v === null || v === undefined ? "—" : `${new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 1 }).format(v)}${unit ? ` ${unit}` : ""}`;
  const valueLabel = (s?: MapStats) => (isSpeed ? fmt(s?.download_median, "Mbit/s") : fmt(s?.share_true, "%"));

  const feature = geo?.features.find((f) => f.properties.code === (selected ?? hovered));
  const stats = feature ? data?.communes[feature.properties.code] : undefined;
  const gpsShare = data && data.located ? Math.round((100 * (data.location_sources.gps ?? 0)) / data.located) : 0;
  const bins = isSpeed ? SPEED_BINS : SHARE_BINS;
  const binLabels = [`< ${bins[0]}`, ...bins.slice(0, -1).map((b, i) => `${b}–${bins[i + 1]}`), `≥ ${bins[bins.length - 1]}`];

  return (
    <section aria-labelledby="map-title" className="space-y-3" id="carte">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="map-title" className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">
            {t("title")}
          </h2>
          <p className="text-sm text-text-secondary dark:text-gray-400 mt-0.5">{t("subtitle")}</p>
        </div>
        {compact && (
          <Link href="/carte" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            {t("openFull")}
            <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        )}
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="inline-flex items-center gap-2">
            <span className="text-text-secondary">{t("kind")}</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as MeasureKind)} className="px-2 py-1.5 rounded-lg bg-card shadow-card text-text-primary dark:text-white cursor-pointer">
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {tTypes(`${k}.name`)}
                </option>
              ))}
            </select>
          </label>
          <div className="inline-flex rounded-lg bg-card shadow-card p-1" role="group" aria-label={t("period")}>
            {PERIODS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={days === d}
                onClick={() => setDays(d)}
                className={cn("px-3 py-1 rounded-md text-xs font-medium cursor-pointer", days === d ? "bg-primary text-white" : "text-text-secondary hover:text-text-primary")}
              >
                {t(`days${d}`)}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-2">
            <span className="text-text-secondary">{t("operator")}</span>
            <select value={operator} onChange={(e) => setOperator(e.target.value)} className="px-2 py-1.5 rounded-lg bg-card shadow-card text-text-primary dark:text-white cursor-pointer">
              <option value="">{t("allOperators")}</option>
              {OPERATORS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className={cn("grid gap-4 sm:gap-6", compact ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 lg:grid-cols-5")}>
        {/* Carte */}
        <div className={cn("bg-card rounded-xl shadow-card p-3 sm:p-4", !compact && "lg:col-span-3")}>
          {measures.error && (
            <ErrorNotice className="mb-3" onRetry={measures.retry}>
              {t("loadError")}
            </ErrorNotice>
          )}
          {shapes.error ? (
            <ErrorNotice onRetry={shapes.retry}>{t("loadError")}</ErrorNotice>
          ) : !proj ? (
            <div className="h-[520px] max-h-[60vh] flex items-center justify-center">
              <BrandSpinner size="md" />
            </div>
          ) : (
            <svg
              viewBox={`-2 -2 ${proj.width + 4} ${proj.height + 4}`}
              className={cn("w-full mx-auto", compact ? "max-h-[440px]" : "max-h-[720px]")}
              role="group"
              aria-label={t("title")}
            >
              <defs>
                <pattern id="few" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="4" height="4" fill={dark ? NO_DATA.dark : NO_DATA.light} />
                  <line x1="0" y1="0" x2="0" y2="4" stroke={ramp[2]} strokeWidth="1.4" />
                </pattern>
              </defs>
              {geo!.features.map((f) => {
                const code = f.properties.code;
                const active = code === selected;
                return (
                  <path
                    key={code}
                    d={proj.paths.get(code)}
                    fill={fillOf(code)}
                    stroke={active ? (dark ? "#fff" : "#1b1f24") : dark ? "#191d23" : "#ffffff"}
                    strokeWidth={active ? 1.6 : 0.6}
                    className="cursor-pointer outline-none transition-[stroke-width] hover:brightness-95 focus-visible:brightness-90"
                    tabIndex={0}
                    role="button"
                    aria-label={`${f.properties.name} : ${data?.communes[code] ? valueLabel(data.communes[code]) : t("noData")}`}
                    onClick={() => setSelected(code)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSelected(code))}
                    onMouseEnter={() => setHovered(code)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <title>{f.properties.name}</title>
                  </path>
                );
              })}
              {/* le contour sélectionné passe au-dessus des voisins */}
              {selected && <path d={proj.paths.get(selected)} fill="none" stroke={dark ? "#fff" : "#1b1f24"} strokeWidth={1.6} pointerEvents="none" />}
            </svg>
          )}
          {/* Légende */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-text-secondary dark:text-gray-400">
            <span className="font-medium">{isSpeed ? t("legendSpeed") : t("legendShare")}</span>
            {ramp.map((c, i) => (
              <span key={c} className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-sm" style={{ background: c }} aria-hidden />
                {binLabels[i]} {isSpeed ? "Mbit/s" : "%"}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <svg width="14" height="14" aria-hidden>
                <rect width="14" height="14" rx="2" fill="url(#few)" />
              </svg>
              {t("tooFew", { n: data?.min_measures ?? 3 })}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-sm" style={{ background: dark ? NO_DATA.dark : NO_DATA.light }} aria-hidden />
              {t("noData")}
            </span>
          </div>
        </div>

        {/* Détail */}
        <aside className={cn("bg-card rounded-xl shadow-card p-4 sm:p-5 space-y-4 self-start", !compact && "lg:col-span-2")} aria-live="polite">
          <div>
            <p className="text-xs uppercase tracking-wide font-semibold text-primary">{t("national")}</p>
            {data ? (
              <p className="text-2xl font-semibold text-text-secondary dark:text-white tabular-nums">{valueLabel(data.national)}</p>
            ) : (
              <div className="h-8 w-32 my-1 rounded ibj-skeleton" aria-hidden />
            )}
            <p className="text-sm text-text-secondary dark:text-gray-400">
              {data ? t("measures", { count: data.national.count }) : <span className="block h-3 w-24 rounded ibj-skeleton" aria-hidden />}
              {data && data.located > 0 && <span className="block text-xs">{t("located", { located: data.located, gps: gpsShare })}</span>}
            </p>
          </div>

          <div className="pt-4 border-t border-black/5 dark:border-white/10">
            {feature ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2">
                  <MapPin className="w-5 h-5 text-primary mt-0.5 shrink-0" aria-hidden />
                  <div>
                    <p className="text-lg font-medium text-text-primary dark:text-white">{feature.properties.name}</p>
                    <p className="text-xs text-text-secondary dark:text-gray-400">{t("department", { name: feature.properties.department })}</p>
                  </div>
                </div>
                <p className="text-sm text-text-secondary dark:text-gray-400">{t("measures", { count: stats?.count ?? 0 })}</p>
                {stats && (isSpeed ? stats.download_median != null : stats.share_true != null) ? (
                  <dl className="grid grid-cols-3 gap-2 text-center">
                    {(isSpeed
                      ? [
                          [t("download"), fmt(stats.download_median, "Mbit/s")],
                          [t("upload"), fmt(stats.upload_median, "Mbit/s")],
                          [t("ping"), fmt(stats.ping_median, "ms")],
                        ]
                      : [[t("share"), fmt(stats.share_true, "%")]]
                    ).map(([k, v]) => (
                      <div key={k} className="rounded-lg bg-background p-2">
                        <dd className="text-sm font-semibold text-text-primary dark:text-white tabular-nums">{v}</dd>
                        <dt className="text-[11px] text-text-secondary dark:text-gray-400">{k}</dt>
                      </div>
                    ))}
                  </dl>
                ) : (
                  stats && <p className="text-sm text-text-secondary">{t("tooFew", { n: data?.min_measures ?? 3 })}</p>
                )}
                {stats && Object.keys(stats.operators).length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-text-secondary dark:text-gray-400 mb-1">{t("byOperator")}</p>
                    <ul className="text-sm space-y-1">
                      {Object.entries(stats.operators)
                        .sort(([, a], [, b]) => b.count - a.count)
                        .map(([op, s]) => (
                          <li key={op} className="flex justify-between gap-2">
                            <span className="text-text-primary dark:text-gray-200">{OPERATORS.find((o) => o.key === op)?.name ?? op}</span>
                            <span className="text-text-secondary tabular-nums">
                              {valueOf(s) != null ? `${valueLabel(s)} · ` : ""}
                              {s.count}
                            </span>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
                {stats?.last_at && (
                  <p className="text-xs text-text-secondary dark:text-gray-400">
                    {t("lastMeasure", { date: new Date(stats.last_at).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR") })}
                  </p>
                )}
                {onTestHere && selected && (
                  <button
                    type="button"
                    onClick={() => onTestHere(feature.properties)}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white text-sm font-medium shadow-md hover:opacity-95 cursor-pointer"
                  >
                    {t("testHere")}
                    <ArrowRight className="w-4 h-4" aria-hidden />
                  </button>
                )}
              </div>
            ) : (
              <p className="text-sm text-text-secondary dark:text-gray-400">{t("selectCommune")}</p>
            )}
          </div>
          <p className="text-xs text-text-secondary dark:text-gray-400">{t("hint")}</p>
          <p className="text-[11px] text-text-secondary dark:text-gray-500">{t("source")}</p>
        </aside>
      </div>

      {/* même contenu que la carte, lisible sans la voir ni la souris */}
      {!compact && geo && data && (
        <details className="bg-card rounded-xl shadow-card p-4 sm:p-5">
          <summary className="cursor-pointer text-sm font-medium text-primary">{t("asTable")}</summary>
          <div className="mt-3 max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("title")}</caption>
              <thead className="sticky top-0 bg-card text-left text-text-secondary">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-semibold">{t("commune")}</th>
                  <th scope="col" className="py-2 px-3 font-semibold text-right">{isSpeed ? t("legendSpeed") : t("legendShare")}</th>
                  <th scope="col" className="py-2 pl-3 font-semibold text-right">{t("count")}</th>
                </tr>
              </thead>
              <tbody>
                {geo.features
                  .filter((f) => data.communes[f.properties.code])
                  .sort((a, b) => a.properties.name.localeCompare(b.properties.name, locale))
                  .map((f) => {
                    const s = data.communes[f.properties.code];
                    return (
                      <tr key={f.properties.code} className="border-t border-black/5 dark:border-white/10">
                        <th scope="row" className="py-1.5 pr-3 font-normal text-left">{f.properties.name}</th>
                        <td className="py-1.5 px-3 text-right tabular-nums">{valueOf(s) == null ? t("tooFew", { n: data.min_measures }) : valueLabel(s)}</td>
                        <td className="py-1.5 pl-3 text-right tabular-nums">{s.count}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
