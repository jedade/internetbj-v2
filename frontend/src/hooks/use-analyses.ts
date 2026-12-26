'use client';

import { useState, useEffect, useCallback } from 'react';
import { AnalysisMenuItem, ProcessedAnalysisItem, AnalysisMenuState } from '@/types/analyses';
import { apiCall, API_ENDPOINTS } from '@/lib/api-config';

/**
 * Hook pour gérer les analyses et leurs menus
 */
export function useAnalyses() {
  const [state, setState] = useState<AnalysisMenuState>({
    items: [],
    loading: true,
    error: null,
  });

  /**
   * Transforme les données de l'API en format utilisable par l'application
   */
  const transformApiData = (apiItems: AnalysisMenuItem[]): ProcessedAnalysisItem[] => {
    return apiItems.map(item => ({
      id: item.id.toString(),
      label: item.title,
      supersetDashboardId: item.widget_uuid, // Le widget_uuid est l'ID du dashboard Superset
      description: item.children || undefined,
      isActive: item.is_active,
      order: item.order,
    }));
  };

  /**
   * Fonction pour récupérer les analyses depuis l'API
   */
  const fetchAnalyses = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, loading: true, error: null }));

      // Essayer d'abord l'API réelle
      let processedData: ProcessedAnalysisItem[];
      
      try {
        // Appel à la nouvelle API /api/menu/
        const apiData = await apiCall<AnalysisMenuItem[]>(API_ENDPOINTS.menu);
        
        // Transformer les données de l'API
        processedData = transformApiData(apiData);
        
        console.log('Données récupérées depuis l\'API:', apiData);
        console.log('Données transformées:', processedData);
        
      } catch (apiError) {
        console.warn('API non disponible, utilisation des données de test:', apiError);
        
        // Fallback sur les données de test
        const mockData: ProcessedAnalysisItem[] = [
        {
          id: 'connectivity-stats',
          label: 'Statistiques de connectivité',
          supersetDashboardId: '747b9814-21b8-4055-9fd9-6f5c556739ad',
          description: 'Analyse de la connectivité internet au Bénin',
          order: 1,
          isActive: true,
        },
        {
          id: 'network-performance',
          label: 'Performance des réseaux',
          supersetDashboardId: 'dashboard-2',
          description: 'Métriques de performance des opérateurs',
          order: 2,
          isActive: true,
        },
        {
          id: 'usage-trends',
          label: 'Tendances d\'usage',
          supersetDashboardId: 'dashboard-3',
          description: 'Évolution de l\'usage internet',
          order: 3,
          isActive: true,
        },
        {
          id: 'regional-analysis',
          label: 'Analyse régionale',
          supersetDashboardId: 'dashboard-4',
          description: 'Comparaison par région',
          order: 4,
          isActive: false, // Exemple d'analyse désactivée
        },
        ];

        // Simuler un délai d'API pour les données de test
        await new Promise(resolve => setTimeout(resolve, 500));
        processedData = mockData;
      }

      // Trier par ordre et filtrer les actives
      const sortedData = processedData
        .filter(item => item.isActive !== false)
        .sort((a, b) => (a.order || 0) - (b.order || 0));

      setState({
        items: sortedData,
        loading: false,
        error: null,
      });

    } catch (error) {
      setState(prev => ({
        ...prev,
        loading: false,
        error: error instanceof Error ? error.message : 'Erreur lors du chargement des analyses',
      }));
    }
  }, []);

  /**
   * Fonction pour récupérer une analyse spécifique
   */
  const getAnalysisById = (id: string): ProcessedAnalysisItem | undefined => {
    return state.items.find(item => item.id === id);
  };

  /**
   * Fonction pour rafraîchir les analyses
   */
  const refreshAnalyses = () => {
    fetchAnalyses();
  };

  // Charger les analyses au montage du composant
  useEffect(() => {
    fetchAnalyses();
  }, [fetchAnalyses]);

  return {
    // État
    analyses: state.items,
    loading: state.loading,
    error: state.error,
    
    // Fonctions
    getAnalysisById,
    refreshAnalyses,
    
    // Utilitaires
    hasAnalyses: state.items.length > 0,
    analysesCount: state.items.length,
  };
}

/**
 * Hook pour gérer l'état du sous-menu analyses
 */
export function useAnalysesSubmenu() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeAnalysisId, setActiveAnalysisId] = useState<string | null>(null);

  const toggleSubmenu = () => setIsOpen(!isOpen);
  const openSubmenu = () => setIsOpen(true);
  const closeSubmenu = () => setIsOpen(false);

  const setActiveAnalysis = (id: string | null) => {
    setActiveAnalysisId(id);
  };

  return {
    isOpen,
    activeAnalysisId,
    toggleSubmenu,
    openSubmenu,
    closeSubmenu,
    setActiveAnalysis,
  };
}
