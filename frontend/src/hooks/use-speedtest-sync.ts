/**
 * Hook pour gérer la synchronisation automatique des tests de vitesse vers le backend
 */

'use client';

import { useState, useCallback } from 'react';
import { SpeedTestHistoryService, SpeedTestHistoryItem } from '@/lib/speed-test-history';
import { saveSpeedTestResult } from '@/lib/speedtest-backend-service';

export interface UseSpeedtestSyncReturn {
  syncHistory: () => Promise<void>;
  syncTest: (testId: string) => Promise<boolean>;
  isSyncing: boolean;
  syncProgress: {
    total: number;
    completed: number;
    failed: number;
  };
}

/**
 * Hook pour synchroniser les tests de vitesse vers le backend
 */
export function useSpeedtestSync(): UseSpeedtestSyncReturn {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState({
    total: 0,
    completed: 0,
    failed: 0
  });

  /**
   * Synchronise un test spécifique
   */
  const syncTest = useCallback(async (testId: string): Promise<boolean> => {
    const history = SpeedTestHistoryService.getHistory();
    const item = history.find(item => item.id === testId);

    if (!item) {
      console.warn(`Test ${testId} non trouvé dans l'historique`);
      return false;
    }

    // Vérifier si déjà synchronisé
    if (item.synced) {
      console.log(`Test ${testId} déjà synchronisé`);
      return true;
    }

    // Vérifier que les données nécessaires sont présentes
    if (!item.server || !item.client) {
      console.warn(`Test ${testId} ne peut pas être synchronisé: données server/client manquantes`);
      return false;
    }

    try {
      const success = await saveSpeedTestResult(item);
      
      if (success) {
        SpeedTestHistoryService.markAsSynced(testId);
        return true;
      } else {
        return false;
      }
    } catch (error) {
      console.error(`Erreur lors de la synchronisation du test ${testId}:`, error);
      return false;
    }
  }, []);

  /**
   * Synchronise tous les tests non synchronisés
   */
  const syncHistory = useCallback(async (): Promise<void> => {
    if (isSyncing) {
      console.log('Synchronisation déjà en cours...');
      return;
    }

    setIsSyncing(true);
    
    try {
      const unsyncedTests = SpeedTestHistoryService.getUnsyncedTests();
      
      if (unsyncedTests.length === 0) {
        console.log('Aucun test à synchroniser');
        setSyncProgress({ total: 0, completed: 0, failed: 0 });
        setIsSyncing(false);
        return;
      }

      setSyncProgress({
        total: unsyncedTests.length,
        completed: 0,
        failed: 0
      });

      let completed = 0;
      let failed = 0;

      // Synchroniser chaque test un par un
      for (const test of unsyncedTests) {
        try {
          const success = await saveSpeedTestResult(test);
          
          if (success) {
            SpeedTestHistoryService.markAsSynced(test.id);
            completed++;
          } else {
            failed++;
          }
          
          // Mettre à jour le progress
          setSyncProgress({
            total: unsyncedTests.length,
            completed,
            failed
          });
        } catch (error) {
          console.error(`Erreur lors de la synchronisation du test ${test.id}:`, error);
          failed++;
          setSyncProgress({
            total: unsyncedTests.length,
            completed,
            failed
          });
        }
      }

      console.log(`Synchronisation terminée: ${completed} réussis, ${failed} échoués`);
    } catch (error) {
      console.error('Erreur lors de la synchronisation de l\'historique:', error);
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing]);

  return {
    syncHistory,
    syncTest,
    isSyncing,
    syncProgress
  };
}

