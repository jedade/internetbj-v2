/**
 * Types pour l'API des analyses et l'intégration Superset
 */

// Type pour un élément de menu d'analyse (basé sur l'API /api/menu/)
export interface AnalysisMenuItem {
  id: number;
  title: string;
  url: string;
  widget_uuid: string;
  order: number;
  parent: number;
  is_active: boolean;
  children: string;
}

// Type pour l'usage interne (transformation de l'API)
export interface ProcessedAnalysisItem {
  id: string;
  label: string;
  supersetDashboardId: string;
  description?: string;
  isActive: boolean;
  order: number;
}

// Type pour la réponse de l'API
export interface AnalysisMenuResponse {
  success: boolean;
  data: AnalysisMenuItem[];
  message?: string;
}

// Type pour l'état de chargement
export interface AnalysisMenuState {
  items: ProcessedAnalysisItem[];
  loading: boolean;
  error: string | null;
}

// Type pour les paramètres Superset
export interface SupersetConfig {
  baseUrl: string;
  guestToken?: string;
  embedId?: string;
}

// Type pour l'embedding Superset
export interface SupersetEmbedProps {
  dashboardId: string;
  title?: string;
  height?: number;
  width?: string;
}

// Type étendu pour la navigation avec sous-menus
export interface NavigationItem {
  name: string;
  href?: string;
  iconName: string;
  hasSubmenu?: boolean;
  submenuItems?: ProcessedAnalysisItem[];
  external?: boolean;
}

// Type pour l'état du menu déroulant
export interface SubmenuState {
  isOpen: boolean;
  activeItemId?: string;
}

// Type pour la réponse de l'API du token invité Superset
export interface SupersetGuestTokenResponse {
  token: string;
}
