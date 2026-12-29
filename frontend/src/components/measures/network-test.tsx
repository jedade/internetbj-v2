"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckCircle2, CircleDashed, Loader2, XCircle } from "lucide-react";
import { STATUS } from "@/components/indicators/palette";
import { useAsync } from "@/hooks/use-indicators";
import { indicatorsApi } from "@/lib/indicators-api";
import { getClientInfo } from "@/lib/client-info";
import { submitMeasurement } from "@/lib/measure-client";
import type { MeasureKind } from "@/lib/measures-api";

type Tri = boolean | null;
type Row = { label: string; value: Tri; detail?: string };

/** Le navigateur peut-il joindre cette adresse ? (requête opaque : seul l'aboutissement compte) */
async function reachable(url: string, timeoutMs = 8000): Promise<{ ok: boolean; ms: number }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const sep = url.includes("?") ? "&" : "?";
    await fetch(`${url}${sep}ibj=${Date.now()}`, { mode: "no-cors", cache: "no-store", signal: ctrl.signal });
    return { ok: true, ms: Math.round(performance.now() - t0) };
  } catch {
    return { ok: false, ms: Math.round(performance.now() - t0) };
  } finally {
    clearTimeout(timer);
  }
}

async function jsonIp(url: string): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(url, { cache: "no-store", signal: ctrl.signal });
    return r.ok ? ((await r.json()) as { ip?: string }).ip ?? null : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Chaque test renvoie les résultats envoyés au serveur (sans adresse IP) et les lignes affichées. */
const TESTS: Record<"ipv6" | "rpki" | "dns", (t: (k: string) => string) => Promise<{ results: Record<string, unknown>; rows: Row[]; verdict: Tri; verdictText: string }>> = {
  async ipv6(t) {
    const [v6, any] = await Promise.all([jsonIp("https://api6.ipify.org?format=json"), jsonIp("https://api64.ipify.org?format=json")]);
    // les deux services muets : résultat inconnu plutôt que « pas d'IPv6 »
    const has: Tri = v6 === null && any === null ? null : !!v6?.includes(":") || !!any?.includes(":");
    const preferred = any ? (any.includes(":") ? "ipv6" : "ipv4") : null;
    return {
      results: { ...(has === null ? {} : { ipv6: has }), preferred },
      rows: [
        { label: t("ipv6.has"), value: has },
        { label: t("ipv6.prefers"), value: preferred === null ? null : preferred === "ipv6", detail: preferred?.toUpperCase() },
      ],
      verdict: has,
      verdictText: has === null ? t("unknown") : has ? t("yes") : t("no"),
    };
  },
  async rpki(t) {
    const [valid, invalid] = await Promise.all([
      reachable("https://valid.rpki.cloudflare.com/"),
      reachable("https://invalid.rpki.cloudflare.com/"),
    ]);
    const rov: Tri = valid.ok ? !invalid.ok : null;
    return {
      results: { ...(rov === null ? {} : { rov }), valid_ok: valid.ok, invalid_ok: invalid.ok },
      rows: [
        { label: t("rpki.valid"), value: valid.ok, detail: valid.ok ? `${valid.ms} ms` : undefined },
        { label: t("rpki.invalid"), value: !invalid.ok, detail: invalid.ok ? t("dns.reachable") : t("dns.blocked") },
      ],
      verdict: rov,
      verdictText: rov === null ? t("rpki.inconclusive") : rov ? t("rpki.protected") : t("rpki.notProtected"),
    };
  },
  async dns(t) {
    const [control, bogus, cloudflare, google] = await Promise.all([
      // paire témoin du même hébergeur : signature valide / signature volontairement cassée
      reachable("https://sigok.ippacket.stream/"),
      reachable("https://sigfail.ippacket.stream/"),
      reachable("https://cloudflare-dns.com/dns-query?name=internet.bj&type=A&ct=application/dns-json"),
      reachable("https://dns.google/resolve?name=internet.bj&type=A"),
    ]);
    const dnssec: Tri = control.ok ? !bogus.ok : null;
    return {
      results: {
        ...(dnssec === null ? {} : { dnssec }),
        doh: { cloudflare: cloudflare.ok ? cloudflare.ms : null, google: google.ok ? google.ms : null },
      },
      rows: [
        { label: t("dns.dnssec"), value: dnssec },
        { label: `${t("dns.doh")} · Cloudflare`, value: cloudflare.ok, detail: cloudflare.ok ? `${cloudflare.ms} ms` : t("dns.blocked") },
        { label: `${t("dns.doh")} · Google`, value: google.ok, detail: google.ok ? `${google.ms} ms` : t("dns.blocked") },
      ],
      verdict: dnssec,
      verdictText: dnssec === null ? t("unknown") : dnssec ? t("dns.validating") : t("dns.notValidating"),
    };
  },
};

function Mark({ value }: { value: Tri }) {
  if (value === null) return <CircleDashed className="w-5 h-5 text-text-secondary shrink-0" aria-hidden />;
  const Icon = value ? CheckCircle2 : XCircle;
  return <Icon className="w-5 h-5 shrink-0" style={{ color: value ? STATUS.good.color : STATUS.poor.color }} aria-hidden />;
}

export function NetworkTest({ kind }: { kind: Extract<MeasureKind, "ipv6" | "rpki" | "dns"> }) {
  const t = useTranslations("measures.net");
  const format = useFormatter();
  const national = useAsync(() => indicatorsApi.snapshot(null, ["pulse_ipv6"]), "net:pulse_ipv6");
  const [running, setRunning] = useState(false);
  const [out, setOut] = useState<Awaited<ReturnType<(typeof TESTS)["ipv6"]>> | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const ipv6Pct = national.data?.items[0]?.latest?.value;
  const run = async () => {
    setRunning(true);
    setSent(null);
    setFailed(false);
    try {
      const r = await TESTS[kind]((k) => t(k));
      setOut(r);
      const saved = await submitMeasurement({ kind, results: r.results }, await getClientInfo());
      setSent(saved.commune ? t("sent", { commune: saved.commune.name }) : t("sentNoCommune"));
    } catch {
      setFailed(true);
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="bg-card rounded-xl shadow-card p-5 sm:p-8 space-y-5" aria-labelledby={`net-${kind}`}>
      <div className="space-y-2">
        <h2 id={`net-${kind}`} className="text-xl sm:text-2xl font-medium text-text-primary dark:text-white">
          {t(`${kind}.title`)}
        </h2>
        <p className="text-sm text-text-secondary dark:text-gray-400 max-w-2xl">
          {kind === "ipv6"
            ? t("ipv6.explain", { pct: ipv6Pct != null ? `${format.number(ipv6Pct, { maximumFractionDigits: 2 })} %` : "—" })
            : t(`${kind}.explain`)}
        </p>
      </div>

      <button
        type="button"
        onClick={run}
        disabled={running}
        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white font-medium shadow-md hover:opacity-95 disabled:opacity-60 cursor-pointer"
      >
        {running && <Loader2 className="w-5 h-5 animate-spin" aria-hidden />}
        {running ? t("running") : out ? t("again") : t("run")}
      </button>

      {out && (
        <div className="space-y-3" aria-live="polite">
          <p className="flex items-center gap-2 text-lg font-medium text-text-primary dark:text-white">
            <Mark value={out.verdict} />
            {out.verdictText}
          </p>
          <ul className="divide-y divide-black/5 dark:divide-white/10 rounded-lg bg-background">
            {out.rows.map((r) => (
              <li key={r.label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="flex items-center gap-2 text-text-primary dark:text-gray-200">
                  <Mark value={r.value} />
                  {r.label}
                </span>
                <span className="text-text-secondary tabular-nums">{r.detail ?? (r.value === null ? t("unknown") : r.value ? t("yes") : t("no"))}</span>
              </li>
            ))}
          </ul>
          {failed && <p className="text-xs text-text-secondary">{t("notSent")}</p>}
          {sent && <p className="text-xs text-text-secondary">{sent}</p>}
        </div>
      )}
    </section>
  );
}
