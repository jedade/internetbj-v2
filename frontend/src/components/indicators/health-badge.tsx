"use client";

import { useTranslations } from "next-intl";
import { CheckCircle2, CircleDashed, MinusCircle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HealthStatus } from "@/types/indicators";
import { STATUS } from "./palette";

const ICONS = { good: CheckCircle2, fair: MinusCircle, poor: XCircle } as const;

/** État Bon / Moyen / Faible : toujours icône + libellé, jamais la couleur seule. */
export function HealthBadge({ status, className, unknownLabel }: { status: HealthStatus | null; className?: string; unknownLabel?: string }) {
  const t = useTranslations("indicators.health");
  if (!status) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-text-secondary bg-background", className)}>
        <CircleDashed className="w-3.5 h-3.5" aria-hidden />
        {unknownLabel ?? t("unknown")}
      </span>
    );
  }
  const Icon = ICONS[status];
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", s.bg, s.text, className)}>
      <Icon className="w-3.5 h-3.5" aria-hidden style={{ color: s.color }} />
      {t(status)}
    </span>
  );
}
