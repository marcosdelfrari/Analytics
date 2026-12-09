"use client";

import { useMemo, useState } from "react";
import { ReportPeriodCalendar } from "@/app/components/report-period-calendar";
import { ReportPeriodSelect } from "@/app/components/report-period-select";
import { formatNumber } from "@/lib/format";
import {
  daysInRange,
  formatRangeLabel,
  type ReportPeriod,
  type TrackingWindow,
} from "@/lib/report-period";
import { isSiteConversionEvent } from "@/lib/tracking-events";

export type TrackerLogHitRow = {
  id: string;
  at: string;
  kind: string;
  name: string;
  path: string;
  url: string;
  referrer: string;
  visitorId: string | null;
  browser: string;
  os: string;
  deviceType: string;
  params: Array<[string, string]>;
  properties: Array<[string, string]>;
};

const FILTER_OPTIONS = [
  { id: "all", label: "Todos" },
  { id: "pageview", label: "PAGEVIEW" },
  { id: "event", label: "EVENT" },
  { id: "conversion", label: "CONVERSION" },
] as const;

type LogFilter = (typeof FILTER_OPTIONS)[number]["id"];

function formatLogTimestamp(iso: string) {
  const date = new Date(iso);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

function shortVisitor(id: string | null) {
  if (!id) return "anon";
  return id.slice(0, 8);
}

function inlinePairs(
  params: Array<[string, string]>,
  properties: Array<[string, string]>,
) {
  const combined = [...properties, ...params].slice(0, 5);
  return combined
    .map(([key, value]) => {
      const compact = value.length > 32 ? `${value.slice(0, 32)}…` : value;
      return `${key}=${compact}`;
    })
    .join(" ");
}

function hitPayloadJson(hit: TrackerLogHitRow) {
  return JSON.stringify(
    {
      id: hit.id,
      timestamp: hit.at,
      kind: hit.kind,
      name: hit.name,
      path: hit.path,
      url: hit.url || null,
      referrer: hit.referrer || null,
      visitorId: hit.visitorId,
      device: {
        type: hit.deviceType || null,
        browser: hit.browser || null,
        os: hit.os || null,
      },
      params: Object.fromEntries(hit.params),
      properties: Object.fromEntries(hit.properties),
    },
    null,
    2,
  );
}

export function TrackerLogPanel({
  period,
  window,
  total,
  limit,
  hits,
}: {
  period: ReportPeriod;
  window: TrackingWindow;
  total: number;
  limit: number;
  hits: TrackerLogHitRow[];
}) {
  const [filter, setFilter] = useState<LogFilter>("all");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const periodLabel = formatRangeLabel(window.from, window.to);
  const days = daysInRange(window.from, window.to);
  const daysText = days === 1 ? "1 dia" : `${days} dias`;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return hits.filter((hit) => {
      if (filter === "pageview" && hit.kind !== "pageview") return false;
      if (filter === "event" && hit.kind === "pageview") return false;
      if (
        filter === "conversion" &&
        (hit.kind === "pageview" || !isSiteConversionEvent(hit.name))
      ) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        hit.name,
        hit.path,
        hit.visitorId ?? "",
        hit.referrer,
        ...hit.params.map(([k, v]) => `${k}=${v}`),
        ...hit.properties.map(([k, v]) => `${k}=${v}`),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [filter, hits, query]);

  function copyJson(hit: TrackerLogHitRow) {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(hitPayloadJson(hit)).then(() => {
      setCopiedId(hit.id);
      setTimeout(() => {
        setCopiedId((current) => (current === hit.id ? null : current));
      }, 1500);
    });
  }

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border bg-surface px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <ReportPeriodSelect
            period={period}
            plain
            pathname="/rastreamento/log"
            defaultDays={7}
          />
          <ReportPeriodCalendar
            label={periodLabel}
            from={window.from}
            to={window.to}
            pathname="/rastreamento/log"
          />
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">
          {periodLabel} · {daysText}
        </p>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-0.5"
            role="tablist"
            aria-label="Filtrar registros do log"
          >
            {FILTER_OPTIONS.map((option) => {
              const selected = filter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilter(option.id)}
                  className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                    selected
                      ? "bg-surface-elevated text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrar por evento, path, visitor, utm..."
            className="h-8 w-64 max-w-full rounded-lg border border-border bg-background px-2.5 font-mono text-[11.5px] text-foreground placeholder:text-muted focus:border-white/30 focus:outline-none"
          />
        </div>
        <p className="font-mono text-[11px] text-muted-foreground">
          {formatNumber(filtered.length)}/{formatNumber(total)} registros
        </p>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-[#0b0c0e] font-mono text-[11.5px]">
        <div className="flex items-center justify-between border-b border-border/80 bg-[#111317] px-3.5 py-2 text-[10.5px] uppercase tracking-wider text-muted">
          <span>stream · últimos registros coletados</span>
          <span>clique na linha para inspecionar JSON</span>
        </div>

        {filtered.length === 0 ? (
          <p className="px-4 py-10 text-center text-[12px] text-muted-foreground">
            Nenhum registro encontrado para esse filtro no intervalo selecionado.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {filtered.map((hit) => {
              const isPageview = hit.kind === "pageview";
              const isConversion =
                !isPageview && isSiteConversionEvent(hit.name);
              const expanded = expandedId === hit.id;
              const badge = isPageview
                ? {
                    label: "PAGEVIEW",
                    cls: "border-sky-500/30 bg-sky-500/10 text-sky-300",
                  }
                : isConversion
                  ? {
                      label: "CONVERSION",
                      cls: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
                    }
                  : {
                      label: "EVENT",
                      cls: "border-amber-500/30 bg-amber-500/10 text-amber-300",
                    };
              const pairs = inlinePairs(hit.params, hit.properties);

              return (
                <li key={hit.id} className="group">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : hit.id)}
                    aria-expanded={expanded}
                    className={`flex w-full flex-wrap items-center gap-x-2.5 gap-y-1 px-3.5 py-2 text-left transition hover:bg-white/[0.04] sm:flex-nowrap ${
                      expanded ? "bg-white/[0.04]" : ""
                    }`}
                  >
                    <span className="shrink-0 tabular-nums text-muted">
                      {formatLogTimestamp(hit.at)}
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wider ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="shrink-0 font-semibold text-foreground">
                      {isPageview ? hit.path : hit.name}
                    </span>
                    {!isPageview ? (
                      <span className="shrink-0 text-muted-foreground">
                        {hit.path}
                      </span>
                    ) : null}
                    <span className="min-w-0 flex-1 truncate text-muted">
                      {pairs || (hit.referrer ? `ref=${hit.referrer}` : "")}
                    </span>
                    <span className="shrink-0 text-[10.5px] text-muted">
                      vid={shortVisitor(hit.visitorId)}
                    </span>
                  </button>

                  {expanded ? (
                    <div className="border-t border-white/[0.06] bg-[#08090b] px-4 py-3">
                      <div className="mb-2 flex items-center justify-between gap-2 text-[10.5px] text-muted">
                        <span>payload bruto</span>
                        <button
                          type="button"
                          onClick={() => copyJson(hit)}
                          className="rounded border border-border bg-surface px-2 py-0.5 text-[10.5px] text-foreground transition hover:bg-surface-elevated"
                        >
                          {copiedId === hit.id ? "Copiado" : "Copiar JSON"}
                        </button>
                      </div>
                      <pre className="overflow-x-auto whitespace-pre-wrap break-all text-[11px] leading-relaxed text-zinc-300">
                        {hitPayloadJson(hit)}
                      </pre>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {total > hits.length ? (
          <p className="border-t border-border/80 bg-[#111317] px-3.5 py-2 text-[10.5px] text-muted">
            Exibindo os {formatNumber(hits.length)} registros mais recentes de{" "}
            {formatNumber(total)} no período (limite {formatNumber(limit)}).
          </p>
        ) : null}
      </section>
    </div>
  );
}
