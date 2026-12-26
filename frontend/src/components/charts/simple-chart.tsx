"use client";

import React, { useMemo } from "react";
import { cn } from "@/lib/utils";
import { ParsedMobileCost } from "@/types/metrics";
import { Loader2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Cell } from "recharts";
import { useTranslations } from 'next-intl';

interface SimpleChartProps {
  title: string;
  type: "line" | "bar" | "horizontal-bar";
  data: Array<Record<string, unknown>> | ParsedMobileCost[];
  className?: string;
  loading?: boolean;
}

// Couleurs pour les opérateurs
const operatorColors: Record<string, string> = {
  'MTN': '#fbbf24', // chart-yellow
  'MOOV': '#fb923c', // chart-orange
  'Celtis': '#3b82f6', // chart-blue
  'default': '#1b76ff', // primary
};

function getOperatorColor(operator: string): string {
  return operatorColors[operator.toUpperCase()] || operatorColors[operator] || operatorColors.default;
}

export function SimpleChart({ title, type, data = [], className, loading = false }: SimpleChartProps) {
  const t = useTranslations('charts');
  
  // Transformer les données pour le graphique de coût mobile
  const mobileCostData = useMemo(() => {
    if (type !== 'bar' || !Array.isArray(data) || data.length === 0) {
      return [];
    }
    
    // Vérifier si c'est un tableau de ParsedMobileCost
    if (data.length > 0 && 'operator' in data[0] && 'cost' in data[0]) {
      return (data as ParsedMobileCost[]).map((item) => ({
        operator: item.operator,
        cost: item.cost,
      }));
    }
    
    return [];
  }, [data, type]);

  if (type === "line") {
    return (
      <div className={cn(
        "bg-card rounded-xl p-4 sm:p-6 shadow-card",
        className
      )}>
        <div className="mb-4 sm:mb-6">
          <h3 className="text-lg sm:text-xl font-medium text-text-primary">
            {title}
          </h3>
        </div>
        
        <div className="h-64 sm:h-80 flex items-end justify-center space-x-4">
          <div className="text-center text-text-muted">
            <div className="w-full h-32 bg-primary/20 rounded-lg mb-2 flex items-center justify-center">
              <span className="text-primary font-medium">{t('chartOf', { title })}</span>
            </div>
            <p className="text-sm">{t('simulatedData')}</p>
          </div>
        </div>
      </div>
    );
  }

  if (type === "bar") {
    return (
      <div className={cn(
        "bg-card rounded-xl p-4 sm:p-6 shadow-card",
        className
      )}>
        <div className="mb-4 sm:mb-6">
          <h3 className="text-lg sm:text-xl font-medium text-text-primary">
            {title}
          </h3>
        </div>
        
        {loading ? (
          <div className="h-48 sm:h-64 flex items-center justify-center">
            <div className="text-center space-y-4">
              <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
              <p className="text-text-secondary text-sm">{t('loading')}</p>
            </div>
          </div>
        ) : mobileCostData.length === 0 ? (
          <div className="h-48 sm:h-64 flex items-center justify-center">
            <p className="text-text-secondary">{t('noData')}</p>
          </div>
        ) : (
          <>
            <div className="h-48 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mobileCostData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#b5b5b5" opacity={0.3} />
                  <XAxis 
                    dataKey="operator"
                    axisLine={false}
                    tickLine={false}
                    tick={{ 
                      fontSize: 12, 
                      fill: '#718ebf',
                      fontFamily: 'SF UI Display'
                    }}
                  />
                  <YAxis 
                    axisLine={false}
                    tickLine={false}
                    tick={{ 
                      fontSize: 12, 
                      fill: '#718ebf',
                      fontFamily: 'SF UI Display'
                    }}
                    tickFormatter={(value) => `${value} FCFA`}
                  />
                  <Bar dataKey="cost" radius={[8, 8, 0, 0]}>
                    {mobileCostData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={getOperatorColor(entry.operator)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            
            <div className="flex justify-center flex-wrap gap-4 mt-4">
              {mobileCostData.map((item, index) => (
                <div key={index} className="flex items-center space-x-2">
                  <div 
                    className="w-3 h-3 rounded" 
                    style={{ backgroundColor: getOperatorColor(item.operator) }}
                  />
                  <span className="text-sm text-text-muted">{item.operator}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  if (type === "horizontal-bar") {
    return (
      <div className={cn(
        "bg-card rounded-xl p-4 sm:p-6 shadow-card",
        className
      )}>
        <div className="mb-4 sm:mb-6">
          <h3 className="text-lg sm:text-xl font-medium text-text-primary">
            {title}
          </h3>
        </div>
        
        <div className="space-y-4">
          <div className="flex items-center space-x-4">
            <span className="text-sm text-text-muted w-12">MTN</span>
            <div className="flex-1 bg-gray-200 rounded-full h-6">
              <div className="bg-chart-yellow h-6 rounded-full" style={{ width: '100%' }}></div>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <span className="text-sm text-text-muted w-12">Moov</span>
            <div className="flex-1 bg-gray-200 rounded-full h-6">
              <div className="bg-chart-orange h-6 rounded-full" style={{ width: '30%' }}></div>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <span className="text-sm text-text-muted w-12">Celtis</span>
            <div className="flex-1 bg-gray-200 rounded-full h-6">
              <div className="bg-chart-blue h-6 rounded-full" style={{ width: '60%' }}></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
