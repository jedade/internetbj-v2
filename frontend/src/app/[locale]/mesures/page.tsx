"use client";

import React, { useEffect } from "react";
import { MainLayout } from "@/components/layout/main-layout";
import { Trash2 } from "lucide-react";
import { SpeedTestNet } from "@/components/ui/speed-test-net";
import { MeasureTypes, type MeasureTypeKey } from "@/components/measures/measure-types";
import { LocationPicker } from "@/components/measures/location-picker";
import { NetworkTest } from "@/components/measures/network-test";
import { CommuneMap } from "@/components/measures/commune-map";
import { useMeasureLocation } from "@/hooks/use-measure-location";
import { useSpeedTestHistory } from "@/lib/speed-test-history";
import { useSpeedtestSync } from "@/hooks/use-speedtest-sync";
import { fontClasses } from "@/lib/fonts";
import { useTranslations, useLocale } from 'next-intl';
import { BrandSpinner } from "@/components/ui/brand-loader";

export default function MesuresPage() {
  const { history, loading, deleteTest, clearHistory, statistics } = useSpeedTestHistory();
  const { syncHistory } = useSpeedtestSync();
  const [useSpeedTestNetLib, setUseSpeedTestNetLib] = React.useState(true);
  const [mounted, setMounted] = React.useState(false);
  const [current, setCurrent] = React.useState<MeasureTypeKey>("speed");
  const { chooseCommune } = useMeasureLocation();
  const t = useTranslations('measures');
  const tHistory = useTranslations('measures.history');
  const tStats = useTranslations('measures.statistics');
  const locale = useLocale();

  // Synchroniser l'historique au chargement de la page
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !loading) {
      // Synchroniser automatiquement tous les tests non synchronisés
      syncHistory().catch(error => {
        console.error('Erreur lors de la synchronisation de l\'historique:', error);
      });
    }
  }, [mounted, loading, syncHistory]);

  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-US', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  };

  return (
    <MainLayout title={t('title')}>
      <div className="max-w-5xl mx-auto space-y-8">
        <MeasureTypes current={current} onSelect={(k) => setCurrent(k)} />

        {/* Où la mesure est faite : position précise ou commune */}
        <LocationPicker />

        {current !== "speed" && current !== "web" && current !== "access" && <NetworkTest key={current} kind={current} />}

        {current === "speed" && (<>
       

        {/* Composant SpeedTest - Choix entre personnalisé et speedtest-net */}
        <div className="flex justify-center">
        <SpeedTestNet />
        </div>


        {/* Statistiques détaillées */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 bg-card rounded-xl p-6 shadow-card">
          <div className="text-center">
            <p className={`${fontClasses.data.number} text-2xl font-bold text-text-primary`}>
              {statistics.averagePing > 0 ? `${statistics.averagePing} ms` : '--'}
            </p>
            <p className={`${fontClasses.body.small} text-text-muted`}>{tStats('averagePing')}</p>
          </div>
          <div className="text-center">
            <p className={`${fontClasses.data.number} text-2xl font-bold text-text-primary`}>
              {statistics.averageDownload > 0 ? `${statistics.averageDownload} Mbps` : '--'}
            </p>
            <p className={`${fontClasses.body.small} text-text-muted`}>{tStats('averageDownload')}</p>
          </div>
          <div className="text-center">
            <p className={`${fontClasses.data.number} text-2xl font-bold text-text-primary`}>
              {statistics.totalTests}
            </p>
            <p className={`${fontClasses.body.small} text-text-muted`}>{tStats('totalTests')}</p>
          </div>
          <div className="text-center">
            <p className={`${fontClasses.data.number} text-2xl font-bold text-text-primary`}>
              {statistics.bestDownload ? `${statistics.bestDownload.download.toFixed(1)} Mbps` : '--'}
            </p>
            <p className={`${fontClasses.body.small} text-text-muted`}>{tStats('bestDownload')}</p>
          </div>
          <div className="text-center">
            <p className={`${fontClasses.data.number} text-2xl font-bold text-text-primary`}>
              {statistics.bestPing ? `${statistics.bestPing.ping} ms` : '--'}
            </p>
            <p className={`${fontClasses.body.small} text-text-muted`}>{tStats('bestPing')}</p>
          </div>
        </div>

        {/* Titre de l'historique */}
        <div className="flex justify-between items-center">
          <h2 className={`${fontClasses.heading.h3} text-text-primary`}>
            {tHistory('title')}
          </h2>
          {history.length > 0 && (
            <button
              onClick={() => {
                if (confirm(tHistory('clearHistoryConfirm'))) {
                  clearHistory();
                }
              }}
              className="flex items-center space-x-2 px-3 py-2 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
            >
              <Trash2 className="h-4 w-4" />
              <span className={fontClasses.body.small}>{tHistory('clearHistory')}</span>
            </button>
          )}
        </div>

        {/* Historique des tests */}
        <div className="bg-card rounded-xl p-6 shadow-card">
          {loading ? (
            <div className="text-center py-8">
              <BrandSpinner size="md" className="mx-auto block" />
              <p className={`${fontClasses.body.base} text-text-muted mt-2`}>
                {tHistory('loading')}
              </p>
            </div>
          ) : history.length === 0 ? (
            <div className="text-center py-12">
              <p className={`${fontClasses.body.base} text-text-muted mb-2`}>
                {tHistory('noTests')}
              </p>
              <p className={`${fontClasses.body.small} text-text-secondary`}>
                {tHistory('startFirstTest')}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border-light">
                    <th className={`${fontClasses.body.small} text-left py-3 px-4 font-medium text-text-primary`}>
                      {tHistory('tableHeaders.dateTime')}
                    </th>
                    <th className={`${fontClasses.body.small} text-left py-3 px-4 font-medium text-text-primary`}>
                      {tHistory('tableHeaders.ping')}
                    </th>
                    <th className={`${fontClasses.body.small} text-left py-3 px-4 font-medium text-text-primary`}>
                      {tHistory('tableHeaders.download')}
                    </th>
                    <th className={`${fontClasses.body.small} text-left py-3 px-4 font-medium text-text-primary`}>
                      {tHistory('tableHeaders.upload')}
                    </th>
                    <th className={`${fontClasses.body.small} text-left py-3 px-4 font-medium text-text-primary`}>
                      {tHistory('tableHeaders.location')}
                    </th>
                    <th className={`${fontClasses.body.small} text-left py-3 px-4 font-medium text-text-primary`}>
                      {tHistory('tableHeaders.operator')}
                    </th>
                    <th className={`${fontClasses.body.small} text-left py-3 px-4 font-medium text-text-primary`}>
                      {tHistory('tableHeaders.actions')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 10).map((test, index) => (
                    <tr 
                      key={test.id} 
                      className={`${index !== history.length - 1 ? 'border-b border-border-light' : ''} hover:bg-gray-50 transition-colors`}
                    >
                      <td className="py-3 px-4">
                        <div className={`${fontClasses.body.small} text-text-primary`}>
                          {formatDate(test.timestamp).split(' ')[0]}
                        </div>
                        <div className={`${fontClasses.body.xs} text-text-muted`}>
                          {formatDate(test.timestamp).split(' ')[1]}
                        </div>
                      </td>
                      <td className={`${fontClasses.body.small} py-3 px-4 text-text-primary`}>
                        {test.ping} ms
                      </td>
                      <td className={`${fontClasses.body.small} py-3 px-4 text-text-primary`}>
                        {test.download.toFixed(2)} Mbps
                      </td>
                      <td className={`${fontClasses.body.small} py-3 px-4 text-text-primary`}>
                        {test.upload.toFixed(2)} Mbps
                      </td>
                      <td className="py-3 px-4">
                        <div className={`${fontClasses.body.small} text-text-primary`}>
                          {test.networkInfo.city}
                        </div>
                        <div className={`${fontClasses.body.xs} text-text-muted`}>
                          {test.networkInfo.ip}
                        </div>
                      </td>
                      <td className={`${fontClasses.body.small} py-3 px-4 text-text-primary`}>
                        {test.networkInfo.isp}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => {
                            if (confirm(tHistory('deleteTestConfirm'))) {
                              deleteTest(test.id);
                            }
                          }}
                          className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                          title={tHistory('deleteTest')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              
              {history.length > 10 && (
                <div className="mt-4 text-center">
                  <p className={`${fontClasses.body.small} text-text-muted`}>
                    {tHistory('showingRecent', { count: history.length })}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
        </>)}

        {/* Carte des communes : « faire un test ici » fixe la commune et remonte au test */}
        <CommuneMap
          onTestHere={(c) => {
            chooseCommune({ code: c.code, name: c.name, department: c.department });
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </div>
    </MainLayout>
  );
}
