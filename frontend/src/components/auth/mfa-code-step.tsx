"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2, MailCheck } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";

/** Deuxième étape de connexion : code à 6 chiffres reçu par e-mail. */
export function MfaCodeStep({ onSuccess }: { onSuccess: () => void }) {
  const t = useTranslations("auth.mfa");
  const { mfaChallenge, verifyMfa, resendMfa, cancelMfa, isLoading, error } = useAuth();
  const [code, setCode] = useState("");
  const [resent, setResent] = useState(false);
  if (!mfaChallenge) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await verifyMfa(code)) onSuccess();
  };

  return (
    <form onSubmit={submit} className="space-y-5" aria-labelledby="mfa-title">
      <div className="flex items-start gap-3">
        <MailCheck className="w-8 h-8 text-primary shrink-0" aria-hidden />
        <div>
          <h3 id="mfa-title" className="font-semibold text-text-primary dark:text-white">
            {t("title")}
          </h3>
          <p className="text-sm text-text-secondary dark:text-gray-400">
            {t("sent", { email: mfaChallenge.email_hint, minutes: Math.round(mfaChallenge.expires_in / 60) })}
          </p>
        </div>
      </div>
      <div>
        <label htmlFor="mfa-code" className="block text-sm font-medium text-text-primary mb-2">
          {t("label")}
        </label>
        <input
          id="mfa-code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          placeholder="••••••"
          className="w-full px-4 py-3 rounded-lg border border-border-light dark:border-gray-600 bg-white text-center text-2xl tracking-[0.5em] font-semibold text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
          disabled={isLoading}
        />
        {error && <p className="mt-2 text-sm text-red-500">{t("invalid")}</p>}
        {resent && !error && <p className="mt-2 text-sm text-text-secondary">{t("resent")}</p>}
      </div>
      <button
        type="submit"
        disabled={isLoading || code.length !== 6}
        className="w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white font-medium py-3 px-6 rounded-lg shadow-md hover:opacity-95 disabled:opacity-60 cursor-pointer"
      >
        {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
        {t("submit")}
      </button>
      <div className="flex justify-between text-sm">
        <button type="button" onClick={cancelMfa} className="text-text-secondary hover:text-primary cursor-pointer">
          {t("back")}
        </button>
        <button
          type="button"
          onClick={async () => {
            setCode("");
            setResent(await resendMfa());
          }}
          className="text-primary hover:underline cursor-pointer"
          disabled={isLoading}
        >
          {t("resend")}
        </button>
      </div>
    </form>
  );
}
