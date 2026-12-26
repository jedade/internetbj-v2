"use client";

import { startNavigationLoader } from "@/components/ui/top-loader";
import { useTranslations } from "next-intl";
import { ArrowRight, Gauge } from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";
import { CommuneMap } from "@/components/measures/commune-map";
import { Link, useRouter } from "@/i18n/routing";
import { useMeasureLocation } from "@/hooks/use-measure-location";

/** Carte des mesures citoyennes, commune par commune (onglet dédié du menu). */
export default function CartePage() {
  const t = useTranslations("mapPage");
  const router = useRouter();
  const { chooseCommune } = useMeasureLocation();

  return (
    <MainLayout title={t("title")}>
      <div className="space-y-6 animate-fade-in">
        <div className="bg-card rounded-xl shadow-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <p className="text-sm sm:text-base text-text-primary dark:text-gray-200 max-w-3xl">{t("intro")}</p>
          <Link
            href="/mesures"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white text-sm font-medium shadow-md hover:opacity-95 shrink-0"
          >
            <Gauge className="w-4 h-4" aria-hidden />
            {t("cta")}
            <ArrowRight className="w-4 h-4" aria-hidden />
          </Link>
        </div>
        <CommuneMap
          onTestHere={(c) => {
            chooseCommune({ code: c.code, name: c.name, department: c.department });
            startNavigationLoader();
            router.push("/mesures");
          }}
        />
      </div>
    </MainLayout>
  );
}
