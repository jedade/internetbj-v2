"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { CustomIcon } from "./custom-icon";
import type { ReactNode } from 'react';

interface StatCardProps {
  title: ReactNode;
  value: string | number;
  icon?: string;
  iconColor?: string;
  className?: string;
  description?: ReactNode;
  descriptionBeforeValue?: boolean;
}

export function StatCard({ 
  title, 
  value, 
  icon: Icon, 
  iconColor = "text-primary-light",
  className,
  description,
  descriptionBeforeValue = false
}: StatCardProps) {
  return (
    <div className={cn(
      "bg-card rounded-xl p-4 sm:p-6 shadow-card hover:shadow-card-hover transition-shadow duration-200",
      className
    )}>
      <div className="flex flex-col items-start justify-between">
        <div className="flex-1 min-w-0">
          <h3 className="text-sm sm:text-base font-primary text-text-primary mb-2 leading-tight">
            {title}
          </h3>
          {!descriptionBeforeValue && <p className="text-2xl sm:text-3xl font-primary text-weight-bold text-text-secondary tracking-wide break-words">
            {value}
          </p>}
         
        </div>
        
       <div className="flex flex-row items-end justify-between w-full">
       {description && !descriptionBeforeValue && (
            <p className="text-xs sm:text-sm text-text-secondary dark:text-gray-400 mt-1">
              {description}
            </p>
          )}
          {description && descriptionBeforeValue && (
            <div className="flex flex-col items-center justify-between">
              <p className="text-xs sm:text-sm text-text-secondary dark:text-gray-400 mt-1">
              {description}
            </p>
            <p className="text-2xl sm:text-3xl font-primary text-weight-bold text-text-secondary tracking-wide break-words">
            {value}
          </p>
            </div>
          )}
       {Icon && (
          <div className="flex-shrink-0">
              <CustomIcon name={Icon} active={true} size={80}/>
          </div>
        )}
       </div>
      </div>
    </div>
  );
}
