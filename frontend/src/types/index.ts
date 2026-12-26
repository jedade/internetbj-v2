// Types pour l'application Internet Society Bénin

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  isConnected: boolean;
}

export interface NetworkStats {
  internetUsers: number;
  activeDomains: number;
  ipv4Addresses: number;
  ipv6Addresses: number;
  userIpAddress: string;
}

export interface PenetrationData {
  year: string;
  penetration: number;
}

export interface OperatorData {
  operator: string;
  cost?: number;
  speed?: number;
  color: string;
}

export interface ChartData {
  penetration: PenetrationData[];
  mobileCosts: OperatorData[];
  mobileSpeeds: OperatorData[];
}

// NavigationItem moved to src/types/analyses.ts to avoid conflicts

export interface ThemeConfig {
  defaultTheme: 'light' | 'dark' | 'system';
  enableSystem: boolean;
}

export interface LanguageOption {
  code: string;
  name: string;
  flag: string;
}

export interface DashboardData {
  networkStats: NetworkStats;
  chartData: ChartData;
  lastUpdated: Date;
}
