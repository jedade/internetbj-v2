"use client";

import React, { useMemo } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Legend } from "recharts";
import { cn } from "@/lib/utils";
import { ParsedPenetrationData } from "@/types/metrics";
import { Loader2 } from "lucide-react";
import { useTranslations } from 'next-intl';

interface PenetrationChartProps {
  className?: string;
  data?: ParsedPenetrationData[];
  loading?: boolean;
}

export function PenetrationChart({ className, data = [], loading = false }: PenetrationChartProps) {
  const t = useTranslations('dashboard.penetration');
  const tCommon = useTranslations('common');
  
  // Transformer les données pour le graphique
  const chartData = useMemo(() => {
    if (!data || data.length === 0) {
      return [];
    }
    
    return data.map((item) => ({
      year: item.year,
      fixe: item.fixe,
      mobile: item.mobile,
      total: item.fixe + item.mobile,
    }));
  }, [data]);

  // Trouver la valeur maximale pour le formatage de l'axe Y
  const maxValue = useMemo(() => {
    if (chartData.length === 0) return 1000;
    return Math.max(...chartData.map(d => Math.max(d.fixe, d.mobile, d.total))) || 1000;
  }, [chartData]);

  return (
    <div className={cn(
      "bg-card rounded-xl p-4 sm:p-6 shadow-card",
      className
    )}>
      <div className="mb-4 sm:mb-6">
        <h3 className="text-lg sm:text-xl font-medium text-text-secondary">
          {t('rate')}
        </h3>
      </div>
      
      {loading ? (
        <div className="h-64 sm:h-80 flex items-center justify-center">
          <div className="text-center space-y-4">
            <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
            <p className="text-text-secondary text-sm">{tCommon('loading')}</p>
          </div>
        </div>
      ) : chartData.length === 0 ? (
        <div className="h-64 sm:h-80 flex items-center justify-center">
          <p className="text-text-secondary">{tCommon('noData')}</p>
        </div>
      ) : (
        <div className="h-64 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
              <CartesianGrid 
                strokeDasharray="3 3" 
                stroke="#b5b5b5" 
                opacity={0.3}
              />
              <XAxis 
                dataKey="year"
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
                tickFormatter={(value) => {
                  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
                  if (value >= 1000) return `${(value / 1000).toFixed(0)}k`;
                  return value.toString();
                }}
              />
              <Legend 
                wrapperStyle={{ paddingTop: '20px' }}
                iconType="line"
              />
              <Line 
                type="monotone" 
                dataKey="fixe" 
                name={t('fixed')}
                stroke="#1b76ff" 
                strokeWidth={3}
                dot={{ 
                  fill: '#1b76ff', 
                  strokeWidth: 2, 
                  r: 4 
                }}
                activeDot={{ 
                  r: 6, 
                  fill: '#1b76ff',
                  stroke: '#fff',
                  strokeWidth: 2
                }}
              />
              <Line 
                type="monotone" 
                dataKey="mobile" 
                name={t('mobile')}
                stroke="#5c9cff" 
                strokeWidth={3}
                dot={{ 
                  fill: '#5c9cff', 
                  strokeWidth: 2, 
                  r: 4 
                }}
                activeDot={{ 
                  r: 6, 
                  fill: '#5c9cff',
                  stroke: '#fff',
                  strokeWidth: 2
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
