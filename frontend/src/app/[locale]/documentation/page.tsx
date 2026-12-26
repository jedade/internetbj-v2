"use client";

import { useLocale, useTranslations } from "next-intl";
import { ExternalLink } from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";
import { Link } from "@/i18n/routing";
import { API_CONFIG } from "@/lib/api-config";

const SECTIONS = ["pages", "indicators", "health", "measures", "privacy", "map", "api", "contribute", "glossary"] as const;

// API publique : chemin et description courte (identiques en français et en anglais)
const ENDPOINTS: [string, string][] = [
  ["/api/v2/themes/", "themes / thèmes"],
  ["/api/v2/catalog/?theme=internet-mobile", "catalog / catalogue"],
  ["/api/v2/series/?metrics=wb_users,a_uniq_mi&from=2015", "series / séries"],
  ["/api/v2/snapshot/?year=2025", "key figures / chiffres clés"],
  ["/api/v2/overview/", "overview / Le Bénin en bref"],
  ["/api/v2/export/?format=xlsx&theme=prix", "export (csv, xlsx, json)"],
  ["/api/v2/milestones/", "history / jalons"],
  ["/api/v2/communes/", "municipalities (GeoJSON) / communes"],
  ["/api/v2/map/?kind=speed&days=90", "map / carte"],
];

const PAGE_LINKS: Record<string, string> = {
  0: "/",
  1: "/indicateurs",
  2: "/carte",
  3: "/mesures",
  4: "/histoire",
};

/** Documentation de la plateforme pour le public : rôle des pages, sources, lecture, vie privée, API. */
export default function DocumentationPage() {
  const t = useTranslations("docsPage");
  const locale = useLocale();
  // typographie française : espace insécable avant ? ! : ;
  const ty = (s: string) => (locale === "fr" ? s.replace(/ ([?!:;»])/g, " $1").replace(/« /g, "« ") : s);
  const pairs = (key: string) => t.raw(key) as [string, string][];
  const list = (key: string) => t.raw(key) as string[];
  const api = API_CONFIG.baseUrl.replace(/\/$/, "");

  return (
    <MainLayout title={t("title")}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
        <nav className="lg:col-span-3 lg:sticky lg:top-4 self-start bg-card rounded-xl shadow-card p-4" aria-label={t("toc")}>
          <p className="text-xs uppercase tracking-wide font-semibold text-text-secondary mb-2">{t("toc")}</p>
          <ol className="space-y-1 text-sm">
            {SECTIONS.map((s, i) => (
              <li key={s}>
                <a href={`#${s}`} className="block px-2 py-1 rounded-md text-text-primary dark:text-gray-200 hover:bg-background hover:text-primary">
                  {i + 1}. {t(`sections.${s}.title`)}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="lg:col-span-9 space-y-5">
          <p className="bg-card rounded-xl shadow-card p-5 text-base text-text-primary dark:text-gray-200 leading-relaxed">{ty(t("intro"))}</p>

          {SECTIONS.map((s) => (
            <section key={s} id={s} className="bg-card rounded-xl shadow-card p-5 sm:p-6 space-y-3 scroll-mt-4" aria-labelledby={`h-${s}`}>
              <h2 id={`h-${s}`} className="text-lg sm:text-xl font-medium text-text-secondary dark:text-white">
                {t(`sections.${s}.title`)}
              </h2>

              {(s === "pages" || s === "glossary" || s === "measures") && (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pairs(`sections.${s}.items`).map(([term, def], i) => (
                    <div key={term} className="rounded-lg bg-background p-3">
                      <dt className="font-medium text-text-primary dark:text-white">
                        {s === "pages" && PAGE_LINKS[i] ? (
                          <Link href={PAGE_LINKS[i]} className="hover:text-primary">
                            {term}
                          </Link>
                        ) : (
                          term
                        )}
                      </dt>
                      <dd className="text-sm text-text-secondary dark:text-gray-400 mt-0.5">{ty(def)}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {(s === "privacy" || s === "contribute") && (
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-text-primary dark:text-gray-300">
                  {list(`sections.${s}.items`).map((x) => (
                    <li key={x}>{ty(x)}</li>
                  ))}
                </ul>
              )}

              {(["p1", "p2", "p3", "p4"] as const)
                .filter((p) => t.has(`sections.${s}.${p}`))
                .map((p) => (
                  <div key={p}>
                    <p className="text-sm text-text-primary dark:text-gray-300 leading-relaxed">{ty(t(`sections.${s}.${p}`))}</p>
                    {s === "api" && p === "p1" && (
                      <div className="mt-3 space-y-3">
                        <ul className="rounded-lg bg-background divide-y divide-black/5 dark:divide-white/10 text-sm">
                          {ENDPOINTS.map(([path, label]) => (
                            <li key={path} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                              <a href={`${api}${path}`} target="_blank" rel="noopener noreferrer" className="font-mono text-xs text-primary hover:underline break-all">
                                GET {path}
                              </a>
                              <span className="text-xs text-text-secondary">{label}</span>
                            </li>
                          ))}
                        </ul>
                        <a
                          href={`${api}/api/schema/swagger-ui/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                        >
                          OpenAPI / Swagger
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden />
                        </a>
                      </div>
                    )}
                  </div>
                ))}
            </section>
          ))}
        </div>
      </div>
    </MainLayout>
  );
}
