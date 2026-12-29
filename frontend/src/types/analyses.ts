/** Élément du menu des analyses (API /api/menu/). */
export interface AnalysisMenuItem {
  id: number;
  title: string;
  widget_uuid: string | null;
  order: number;
  is_active: boolean;
  children?: AnalysisMenuItem[];
}

export interface Analysis {
  id: string;
  label: string;
  /** identifiant du tableau de bord Superset à intégrer */
  dashboardId: string;
}
