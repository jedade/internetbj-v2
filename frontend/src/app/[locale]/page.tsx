"use client";

import { useEffect, useMemo, useState } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { IPAddressCard } from "@/components/ui/ip-address-card";
import { StatCard } from "@/components/ui/stat-card";
import { HistoryTeaser } from "@/components/indicators/history-teaser";
import { CommuneMap } from "@/components/measures/commune-map";
import { BeninOverview } from "@/components/indicators/benin-overview";
import { MyConnection } from "@/components/indicators/my-connection";
import WelcomeModal from "@/components/modals/welcome-modal";
import { useUserIP } from "@/hooks/use-user-ip";
import { useAsync, useSeries } from "@/hooks/use-indicators";
import { indicatorsApi } from "@/lib/indicators-api";
import { formatChange, formatParts, formatPeriod } from "@/lib/indicators-format";
import { Link } from "@/i18n/routing";
import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { Snapshot } from "@/types/indicators";
import { SkeletonCard } from "@/components/ui/brand-loader";

// Indicateurs de l'API v2 affichés sur l'accueil (configurables dans l'admin)
const CARDS = ["a_uniq_mi", "a_uniq_mi_pen", "a_bj", "afr_ipv4", "afr_ipv6"];

export default function Dashboard() {
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);
  const t = useTranslations("dashboard");
  const tCommon = useTranslations("common");
  const locale = useLocale();

  // Hook pour récupérer l'IP réelle de l'utilisateur
  const { ipInfo, loading: ipLoading } = useUserIP();

  // Dernières valeurs des indicateurs des cartes
  const snapshot = useAsync<Snapshot>(() => indicatorsApi.snapshot(null, CARDS), `home:${CARDS.join(",")}`);
  const domains = useSeries(["a_bj"]);
  const latest = useMemo(() => {
    const m = new Map<string, NonNullable<Snapshot["items"][number]["latest"]>>();
    snapshot.data?.items.forEach((it) => it.latest && m.set(it.slug, it.latest));
    return m;
  }, [snapshot.data]);

  // Évolution des noms de domaine .bj depuis la première année disponible
  const domainGrowth = useMemo(() => {
    const pts = domains.data?.series[0]?.points ?? [];
    if (pts.length < 2 || !pts[0].value) return null;
    const first = pts[0];
    const last = pts[pts.length - 1];
    return { pct: ((last.value - first.value) / first.value) * 100, since: first.year };
  }, [domains.data]);

  // Vérifier si c'est la première visite
  useEffect(() => {
    const hasVisitedBefore = localStorage.getItem("hasVisitedInternetBj");
    if (!hasVisitedBefore) {
      const timer = setTimeout(() => setShowWelcomeModal(true), 1000);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleCloseWelcomeModal = () => {
    setShowWelcomeModal(false);
    localStorage.setItem("hasVisitedInternetBj", "true");
  };

  const users = latest.get("a_uniq_mi");
  const usersPct = latest.get("a_uniq_mi_pen");
  const usersParts = formatParts(users?.value, "personnes", locale);
  const bj = latest.get("a_bj");
  const v4 = latest.get("afr_ipv4");
  const v6 = latest.get("afr_ipv6");
  const fmt = (v?: number) => formatParts(v, "", locale).num;

  return (
    <MainLayout title={t("title")}>
      <div className="space-y-4 sm:space-y-6 animate-fade-in">
        {/* Cartes de statistiques */}
        {snapshot.loading && !snapshot.data ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6" role="status" aria-label={t("loading")}>
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : snapshot.error ? (
          <div className="bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 p-4">
            <p className="text-red-700 dark:text-red-300">
              {t("error")}: {snapshot.error}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            <StatCard
              title={t("internetUsers.title")}
              value={users ? usersParts.num : "--"}
              icon={"internaut_number_icon"}
              iconColor="text-primary-light"
              description={
                <span className="flex flex-row items-center justify-between gap-2">
                  <span className="w-4 h-4 bg-chart-blue rounded-full shrink-0"></span>
                  <span>
                    {usersPct && users
                      ? t("populationShare", { pct: formatParts(usersPct.value, "%", locale).num + " %", period: formatPeriod(users.period, locale) })
                      : "--"}
                  </span>
                </span>
              }
            />

            <StatCard
              title={t("domains.title")}
              value={bj ? fmt(bj.value) : "--"}
              icon={"domain_number_icon"}
              iconColor="text-primary-light"
              description={
                domainGrowth ? (
                  <span className="flex flex-row items-center justify-between gap-2">
                    <span className={`font-regular ${domainGrowth.pct >= 0 ? "text-[#00B69B]" : "text-red-500"}`}>
                      {formatChange(domainGrowth.pct, locale)}
                    </span>
                    <span>
                      {t("domains.since")} {domainGrowth.since}
                    </span>
                  </span>
                ) : (
                  <span className="text-text-secondary">--</span>
                )
              }
            />

            <StatCard
              title={t("ipAddresses.title")}
              value={v4 || v6 ? `${fmt(v4?.value)} | ${fmt(v6?.value)}` : "-- | --"}
              icon={"ip_number_icon"}
              iconColor="text-primary-light"
              description={
                <span className="flex flex-row items-center justify-between gap-5">
                  <span>{t("ipAddresses.ipv4")}</span>
                  <span>{t("ipv6Blocks")}</span>
                </span>
              }
              descriptionBeforeValue={true}
            />
          </div>
        )}

        {/* Barre d'information IP */}
        <IPAddressCard
          ipv4Address={ipInfo?.ip || tCommon("loading")}
          loading={ipLoading}
          location={ipInfo ? `${ipInfo.city}, ${ipInfo.country}` : undefined}
          isp={ipInfo?.isp}
        />

        {/* Votre connexion : opérateur, IPv6, débit, chiffres de l'opérateur */}
        <MyConnection ipInfo={ipLoading ? null : ipInfo} />

        {/* L'état d'Internet au Bénin en un coup d'œil */}
        <BeninOverview />

        {/* La qualité mesurée par les visiteurs, commune par commune */}
        <CommuneMap compact />

        {/* Le chemin parcouru depuis 1995 : courbe + derniers jalons */}
        <HistoryTeaser />

        <div className="flex justify-center">
          <Link
            href="/indicateurs"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white text-sm font-medium shadow-md hover:opacity-95"
          >
            {t("allIndicators")}
            <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        </div>
      </div>

      {/* Modal de bienvenue */}
      <WelcomeModal isOpen={showWelcomeModal} onClose={handleCloseWelcomeModal} />
    </MainLayout>
  );
}
