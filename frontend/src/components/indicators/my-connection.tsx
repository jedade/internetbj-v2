"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Building2, Gauge, Network, Users } from "lucide-react";
import { Link } from "@/i18n/routing";
import { IllustratedTile } from "@/components/ui/illustrated-tile";
import { useAsync } from "@/hooks/use-indicators";
import { indicatorsApi } from "@/lib/indicators-api";
import { formatChange, formatParts, formatPeriod } from "@/lib/indicators-format";
import { detectOperator } from "@/lib/operators";
import { useSpeedTestHistory } from "@/lib/speed-test-history";
import type { UserIPInfo } from "@/hooks/use-user-ip";
import type { Snapshot } from "@/types/indicators";

const NATIONAL = ["pulse_dl_mobile", "pulse_dl_fixe", "pulse_ipv6"];

/** IPv6 : l'adresse n'est joignable que si la connexion de l'utilisateur a une adresse IPv6. */
function useIPv6() {
  const [state, setState] = useState<"checking" | "yes" | "no">("checking");
  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    fetch("https://api6.ipify.org?format=json", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { ip?: string }) => setState(j.ip?.includes(":") ? "yes" : "no"))
      .catch(() => setState("no"))
      .finally(() => clearTimeout(t));
    return () => ctrl.abort();
  }, []);
  return state;
}

/**
 * « Votre connexion » : opérateur, IPv6, dernier débit mesuré et chiffres de l'opérateur,
 * comparés aux indicateurs nationaux. Tout est calculé dans le navigateur.
 */
export function MyConnection({ ipInfo }: { ipInfo: UserIPInfo | null }) {
  const t = useTranslations("myConnection");
  const locale = useLocale();
  const ipv6 = useIPv6();
  const { history } = useSpeedTestHistory();
  const operator = useMemo(() => (ipInfo ? detectOperator(ipInfo.isp, ipInfo.org) : null), [ipInfo]);
  const abroad = !!ipInfo && ipInfo.country !== "Bénin" && ipInfo.country !== "Benin" && ipInfo.country !== "Inconnu";

  const slugs = [...NATIONAL, ...(operator ? [operator.subs, operator.total, ...(operator.traffic ? [operator.traffic] : [])] : [])];
  const key = slugs.join(",");
  const snap = useAsync<Snapshot>(() => indicatorsApi.snapshot(null, slugs), `myconn:${key}`);
  const latest = (slug?: string) => snap.data?.items.find((i) => i.slug === slug)?.latest ?? null;

  const pct = (v?: number | null) => (v === null || v === undefined ? "—" : `${formatParts(v, "%", locale).num} %`);
  const mbps = (v: number) => `${formatParts(v, "Mbit/s", locale).num} ${formatParts(v, "Mbit/s", locale).unit}`;

  // débit : dernier test comparé au débit moyen du même type d'accès
  const last = history[0];
  const kind = operator?.kind ?? "mobile";
  const national = latest(kind === "fixe" ? "pulse_dl_fixe" : "pulse_dl_mobile");
  const diff = last && national?.value ? ((last.download - national.value) / national.value) * 100 : null;

  // opérateur : abonnements et part de marché (même période que le total)
  const subs = latest(operator?.subs);
  const total = latest(operator?.total);
  const share = subs && total && subs.period === total.period && total.value ? (subs.value / total.value) * 100 : null;

  const operatorName = operator?.name ?? (abroad ? t("outsideBenin") : t("unknownOperator"));
  const kindLabel = t(kind === "fixe" ? "kindFixe" : "kindMobile");

  return (
    <section aria-labelledby="myconn-title" className="space-y-3">
      <div>
        <h2 id="myconn-title" className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">
          {t("title")}
        </h2>
        <p className="text-sm text-text-secondary dark:text-gray-400 mt-0.5">{t("subtitle")}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6">
        <IllustratedTile
          title={t("operator")}
          icon={Building2}
          value={ipInfo ? operatorName : <span className="block h-8 w-36 rounded ibj-skeleton" aria-hidden />}
          description={
            ipInfo && (
              <>
                {ipInfo.asn ? t("network", { asn: ipInfo.asn }) : ipInfo.isp}
                {ipInfo.city && ipInfo.city !== "Inconnu" ? ` · ${ipInfo.city}` : ""}
                {ipInfo.org && ipInfo.org !== operatorName && <span className="block truncate" title={ipInfo.org}>{ipInfo.org}</span>}
              </>
            )
          }
        />

        <IllustratedTile
          title={t("ipv6")}
          icon={Network}
          value={ipv6 === "checking" ? t("ipv6Checking") : t(ipv6 === "yes" ? "ipv6Yes" : "ipv6No")}
          description={ipv6 !== "checking" && t(ipv6 === "yes" ? "ipv6YesDesc" : "ipv6NoDesc", { pct: pct(latest("pulse_ipv6")?.value) })}
        />

        <IllustratedTile
          title={t("speed")}
          icon={Gauge}
          value={last ? mbps(last.download) : t("noTest")}
          description={
            last ? (
              <>
                {diff !== null && national && (
                  <span className="block">
                    <span className={diff >= 0 ? "text-[#00B69B] font-medium" : "text-red-500 font-medium"}>{formatChange(diff, locale)}</span>{" "}
                    {t("vsNational", { kind: kindLabel, national: mbps(national.value) })}
                  </span>
                )}
                <span className="block">
                  {t("testedOn", { date: new Date(last.timestamp).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR") })}
                </span>
              </>
            ) : (
              t("noTestDesc")
            )
          }
          footer={
            <Link href="/mesures" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              {t("runTest")}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            </Link>
          }
        />

        <IllustratedTile
          title={t("operatorStats", { operator: ipInfo ? operatorName : t("operator") })}
          icon={Users}
          value={!ipInfo || (operator && snap.loading) ? <span className="block h-8 w-28 rounded ibj-skeleton" aria-hidden /> : subs ? formatParts(subs.value, "", locale).num : "—"}
          description={
            !ipInfo ? null : subs ? (
              <>
                <span className="block">{t("operatorSubs", { kind: kindLabel })}</span>
                <span className="block">
                  {share !== null
                    ? t("operatorShare", { share: pct(share), period: formatPeriod(subs.period, locale) })
                    : formatPeriod(subs.period, locale)}
                </span>
              </>
            ) : (
              t("operatorNoData")
            )
          }
          footer={
            <Link
              href={{
                pathname: "/indicateurs/explorer",
                query: operator ? { theme: kind === "fixe" ? "internet-fixe" : "internet-mobile", metric: operator.subs } : { theme: "internet-mobile" },
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              {t("seeOperator")}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            </Link>
          }
        />
      </div>
    </section>
  );
}
