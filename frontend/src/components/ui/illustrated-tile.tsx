import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Carte au style des cartes de l'accueil (StatCard) : titre, grande valeur, description
 * et grande icône bleue au trait en bas à droite.
 */
export function IllustratedTile({
  title,
  value,
  description,
  icon: Icon,
  badge,
  footer,
  className,
}: {
  title: ReactNode;
  value?: ReactNode;
  description?: ReactNode;
  icon: LucideIcon;
  badge?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("bg-card rounded-xl p-4 sm:p-6 shadow-card hover:shadow-card-hover transition-shadow duration-200 flex flex-col", className)}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm sm:text-base font-primary text-text-primary dark:text-white leading-tight">{title}</h3>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>
      {value !== undefined && (
        <p className="mt-2 text-2xl sm:text-3xl font-primary text-text-secondary dark:text-white tracking-wide break-words">{value}</p>
      )}
      <div className="mt-auto pt-3 flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          {description && <div className="text-xs sm:text-sm text-text-secondary dark:text-gray-400 leading-relaxed">{description}</div>}
          {footer}
        </div>
        <Icon className="w-16 h-16 sm:w-[72px] sm:h-[72px] shrink-0 text-primary-light" strokeWidth={1.6} aria-hidden />
      </div>
    </div>
  );
}
