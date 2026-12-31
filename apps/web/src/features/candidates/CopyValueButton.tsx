"use client";

import { Copy } from "lucide-react";
import { useTranslations } from "next-intl";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "@/lib/notification-island/toast";
import { useIdentityRevealed } from "@/features/candidates/IdentityShield";

type CopyField = "name" | "email" | "phone";

export function CopyValueButton({
  value,
  field,
}: {
  value: string;
  field: CopyField;
}) {
  const revealed = useIdentityRevealed();
  const t = useTranslations("features.candidates.copyValue");

  if (!revealed || !value) return null;

  async function copyValue() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("copied", { label: t(field) }));
    } catch {
      toast.error(t("copyFailed"));
    }
  }

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => void copyValue()}
            aria-label={t("copy", { label: t(field) })}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-soft-ink transition-colors hover:bg-card-inset hover:text-near-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Copy className="size-3.5" strokeWidth={1.7} />
          </button>
        </TooltipTrigger>
        <TooltipContent>{t("copy", { label: t(field) })}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
