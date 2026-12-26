"use client";

import React from "react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer } from "recharts";
import { cn } from "@/lib/utils";
import { useTranslations } from 'next-intl';

interface MobileCostChartProps {
  className?: string;
}

// Données simulées basées sur la maquette - Utilisation du design system
const data = [
  { operator: "MTN", cost: 1000, color: "rgb(248 189 0)" }, // chart-yellow
  { operator: "Moov", cost: 1000, color: "rgb(255 138 88)" }, // chart-orange
  { operator: "Celtis", cost: 500, color: "rgb(73 155 255)" }, // chart-blue
];

export function MobileCostChart({ className }: MobileCostChartProps) {
  const t = useTranslations('charts.mobileCost');
  
  return (
    <div className={cn(
      "bg-card rounded-xl p-4 sm:p-6 shadow-card",
      className
    )}>
      <div className="mb-4 sm:mb-6">
        <h3 className="text-lg sm:text-xl font-medium text-text-primary dark:text-dark-text">
          {t('title')}
        </h3>
      </div>
      
      <div className="h-48 sm:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
            <XAxis 
              dataKey="operator"
              axisLine={false}
              tickLine={false}
              tick={{ 
                fontSize: 14, 
                fill: 'rgb(113 142 191)', // text-muted du design system
                fontFamily: 'SF UI Display'
              }}
            />
            <YAxis 
              axisLine={false}
              tickLine={false}
              tick={{ 
                fontSize: 14, 
                fill: 'rgb(113 142 191)', // text-muted du design system
                fontFamily: 'SF UI Display'
              }}
              tickFormatter={(value) => `${value} ${t('currency').toLowerCase()}`}
              domain={[0, 1200]}
            />
            <Bar 
              dataKey="cost" 
              radius={[8, 8, 8, 8]}
            >
              {data.map((entry, index) => (
                <Bar key={`cell-${index}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      
      {/* Légende personnalisée */}
      <div className="flex justify-center space-x-8 mt-4">
        {data.map((item) => (
          <div key={item.operator} className="flex items-center space-x-2">
            <div 
              className="w-3 h-3 rounded"
              style={{ backgroundColor: item.color }}
            />
            <span className="text-sm text-text-muted dark:text-gray-400 font-medium">
              {item.operator}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
