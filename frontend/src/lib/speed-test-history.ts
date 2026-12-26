/**
 * Service pour gérer l'historique des tests de vitesse
 */

import { SpeedTestResults, SpeedTestServer } from './speedtest-net-service';

export interface SpeedTestHistoryItem {
  id: string;
  timestamp: Date;
  ping: number;
  download: number;
  upload: number;
  jitter: number;
  packetLoss: number;
  networkInfo: {
    ip: string;
    city: string;
    country: string;
    isp: string;
  };
  // Données complètes pour la synchronisation
  server?: SpeedTestServer;
  client?: {
    ip: string;
    isp: string;
    country: string;
    city: string;
    lat: number;
    lon: number;
  };
  // Statut de synchronisation
  synced: boolean;
  syncedAt?: Date;
}

const STORAGE_KEY = 'speedtest_history';
const MAX_HISTORY_ITEMS = 50; // Limiter à 50 tests pour éviter de surcharger le localStorage

/**
 * Service pour gérer l'historique des tests de vitesse
 */
export class SpeedTestHistoryService {
  
  /**
   * Sauvegarde un résultat de test dans l'historique
   */
  static saveTestResult(result: SpeedTestResults): SpeedTestHistoryItem {
    const historyItem: SpeedTestHistoryItem = {
      id: this.generateId(),
      timestamp: result.timestamp,
      ping: result.ping,
      download: result.download,
      upload: result.upload,
      jitter: result.jitter,
      packetLoss: 0, // Speedtest.net ne calcule pas la perte de paquets
      networkInfo: {
        ip: result.client.ip,
        city: result.client.city,
        country: result.client.country,
        isp: result.client.isp
      },
      // Données complètes pour la synchronisation
      server: result.server,
      client: {
        ip: result.client.ip,
        isp: result.client.isp,
        country: result.client.country,
        city: result.client.city,
        lat: result.client.lat,
        lon: result.client.lon
      },
      // Initialiser comme non synchronisé
      synced: false
    };

    const history = this.getHistory();
    history.unshift(historyItem); // Ajouter au début

    // Limiter le nombre d'éléments
    if (history.length > MAX_HISTORY_ITEMS) {
      history.splice(MAX_HISTORY_ITEMS);
    }

    this.saveHistory(history);
    return historyItem;
  }

  /**
   * Récupère l'historique complet des tests
   */
  static getHistory(): SpeedTestHistoryItem[] {
    try {
      // Vérifier si localStorage est disponible (côté client uniquement)
      if (typeof window === 'undefined' || !window.localStorage) {
        return [];
      }

      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return [];

      const parsed = JSON.parse(stored);
      // Convertir les timestamps en objets Date et gérer la rétrocompatibilité
      return parsed.map((item: any) => ({
        ...item,
        timestamp: new Date(item.timestamp),
        // Rétrocompatibilité : si synced n'existe pas, initialiser à false
        synced: item.synced ?? false,
        syncedAt: item.syncedAt ? new Date(item.syncedAt) : undefined
      }));
    } catch (error) {
      console.error('Erreur lors de la récupération de l\'historique:', error);
      return [];
    }
  }

  /**
   * Récupère les N derniers tests
   */
  static getRecentTests(count: number = 10): SpeedTestHistoryItem[] {
    const history = this.getHistory();
    return history.slice(0, count);
  }

  /**
   * Supprime un test de l'historique
   */
  static deleteTest(id: string): boolean {
    try {
      const history = this.getHistory();
      const filteredHistory = history.filter(item => item.id !== id);
      
      if (filteredHistory.length === history.length) {
        return false; // Aucun élément supprimé
      }

      this.saveHistory(filteredHistory);
      return true;
    } catch (error) {
      console.error('Erreur lors de la suppression du test:', error);
      return false;
    }
  }

  /**
   * Vide complètement l'historique
   */
  static clearHistory(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return;
      }
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error('Erreur lors de la suppression de l\'historique:', error);
    }
  }

  /**
   * Calcule les statistiques de l'historique
   */
  static getStatistics(): {
    totalTests: number;
    averageDownload: number;
    averageUpload: number;
    averagePing: number;
    bestDownload: SpeedTestHistoryItem | null;
    bestUpload: SpeedTestHistoryItem | null;
    bestPing: SpeedTestHistoryItem | null;
  } {
    const history = this.getHistory();
    
    if (history.length === 0) {
      return {
        totalTests: 0,
        averageDownload: 0,
        averageUpload: 0,
        averagePing: 0,
        bestDownload: null,
        bestUpload: null,
        bestPing: null
      };
    }

    const totalDownload = history.reduce((sum, item) => sum + item.download, 0);
    const totalUpload = history.reduce((sum, item) => sum + item.upload, 0);
    const totalPing = history.reduce((sum, item) => sum + item.ping, 0);

    const bestDownload = history.reduce((best, current) => 
      current.download > best.download ? current : best
    );
    
    const bestUpload = history.reduce((best, current) => 
      current.upload > best.upload ? current : best
    );
    
    const bestPing = history.reduce((best, current) => 
      current.ping < best.ping ? current : best
    );

    return {
      totalTests: history.length,
      averageDownload: Math.round((totalDownload / history.length) * 100) / 100,
      averageUpload: Math.round((totalUpload / history.length) * 100) / 100,
      averagePing: Math.round((totalPing / history.length) * 100) / 100,
      bestDownload,
      bestUpload,
      bestPing
    };
  }

  /**
   * Exporte l'historique au format JSON
   */
  static exportHistory(): string {
    const history = this.getHistory();
    return JSON.stringify(history, null, 2);
  }

  /**
   * Importe un historique depuis JSON
   */
  static importHistory(jsonData: string): boolean {
    try {
      const imported = JSON.parse(jsonData);
      
      // Valider la structure des données
      if (!Array.isArray(imported)) {
        throw new Error('Les données importées ne sont pas un tableau');
      }

      // Valider chaque élément
      const validatedHistory = imported.map((item: SpeedTestResults) => {
        if (!item.testId || !item.timestamp || typeof item.ping !== 'number') {
          throw new Error('Structure de données invalide');
        }
        
        return {
          ...item,
          timestamp: new Date(item.timestamp)
        };
      });

      this.saveHistory(validatedHistory as unknown as SpeedTestHistoryItem[]);
      return true;
    } catch (error) {
      console.error('Erreur lors de l\'importation:', error);
      return false;
    }
  }

  /**
   * Sauvegarde l'historique dans le localStorage
   */
  private static saveHistory(history: SpeedTestHistoryItem[]): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch (error) {
      console.error('Erreur lors de la sauvegarde de l\'historique:', error);
      // Si le localStorage est plein, supprimer les anciens éléments
      if (error instanceof Error && error.name === 'QuotaExceededError') {
        const reducedHistory = history.slice(0, Math.floor(MAX_HISTORY_ITEMS / 2));
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(reducedHistory));
        } catch (secondError) {
          console.error('Impossible de sauvegarder même avec un historique réduit:', secondError);
        }
      }
    }
  }

  /**
   * Marque un test comme synchronisé
   */
  static markAsSynced(id: string): boolean {
    try {
      const history = this.getHistory();
      const item = history.find(item => item.id === id);
      
      if (!item) {
        return false;
      }

      item.synced = true;
      item.syncedAt = new Date();
      
      this.saveHistory(history);
      return true;
    } catch (error) {
      console.error('Erreur lors du marquage du test comme synchronisé:', error);
      return false;
    }
  }

  /**
   * Récupère tous les tests non synchronisés
   */
  static getUnsyncedTests(): SpeedTestHistoryItem[] {
    const history = this.getHistory();
    return history.filter(item => !item.synced && item.server && item.client);
  }

  /**
   * Met à jour le statut de synchronisation d'un test
   */
  static updateSyncStatus(id: string, synced: boolean): boolean {
    try {
      const history = this.getHistory();
      const item = history.find(item => item.id === id);
      
      if (!item) {
        return false;
      }

      item.synced = synced;
      if (synced) {
        item.syncedAt = new Date();
      } else {
        item.syncedAt = undefined;
      }
      
      this.saveHistory(history);
      return true;
    } catch (error) {
      console.error('Erreur lors de la mise à jour du statut de synchronisation:', error);
      return false;
    }
  }

  /**
   * Génère un ID unique pour un test
   */
  private static generateId(): string {
    return `test_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}

/**
 * Hook React pour utiliser l'historique des tests
 */
export function useSpeedTestHistory() {
  const [history, setHistory] = React.useState<SpeedTestHistoryItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [mounted, setMounted] = React.useState(false);

  // Gérer l'état de montage pour éviter les erreurs d'hydratation
  React.useEffect(() => {
    setMounted(true);
  }, []);

  // Charger l'historique au montage côté client uniquement
  React.useEffect(() => {
    if (!mounted) return;

    const loadHistory = () => {
      try {
        const historyData = SpeedTestHistoryService.getHistory();
        setHistory(historyData);
      } catch (error) {
        console.error('Erreur lors du chargement de l\'historique:', error);
      } finally {
        setLoading(false);
      }
    };

    loadHistory();
  }, [mounted]);

  const saveTest = React.useCallback((result: SpeedTestResults) => {
    const savedItem = SpeedTestHistoryService.saveTestResult(result);
    setHistory(prev => [savedItem, ...prev.slice(0, MAX_HISTORY_ITEMS - 1)]);
    return savedItem;
  }, []);

  const deleteTest = React.useCallback((id: string) => {
    const success = SpeedTestHistoryService.deleteTest(id);
    if (success) {
      setHistory(prev => prev.filter(item => item.id !== id));
    }
    return success;
  }, []);

  const clearHistory = React.useCallback(() => {
    SpeedTestHistoryService.clearHistory();
    setHistory([]);
  }, []);

  const statistics = React.useMemo(() => {
    return SpeedTestHistoryService.getStatistics();
  }, []);

  return {
    history,
    loading,
    saveTest,
    deleteTest,
    clearHistory,
    statistics
  };
}

// Import React pour le hook
import React from 'react';
