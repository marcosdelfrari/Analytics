"use client";

import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { VisitorJourneyCard } from "@/app/components/visitor-journey-card";
import { buildVisitorJourneys } from "@/lib/visitor-journey";

function subscribeNoop() {
  return () => {};
}

function useIsClient() {
  return useSyncExternalStore(subscribeNoop, () => true, () => false);
}
import { formatNumber } from "@/lib/format";
import { formatRangeLabel, type TrackingWindow } from "@/lib/report-period";
import {
  countDistinctVisitorsForEventHits,
  isSiteConversionEvent,
} from "@/lib/tracking-events";
import {
  trackingMediaOriginLabel,
  type TrackingMediaOrigin,
} from "@/lib/utm-platform";

export type HistoryTarget =
  | { type: "page"; path: string }
  | { type: "event"; name: string; origin?: TrackingMediaOrigin };

type HistoryHit = {
  id: string;
  at: string;
  kind: string;
  name: string;
  path: string;
  url: string;
  referrer: string;
  visitorId: string | null;
  params: Array<[string, string]>;
  properties: Array<[string, string]>;
};

type HistoryPayload = {
  total: number;
  limit: number;
  hits: HistoryHit[];
  journeyHits?: HistoryHit[];
};

const HISTORY_VIEWS = [
  { id: "journeys", label: "Jornadas" },
  { id: "records", label: "Registros" },
] as const;

type HistoryView = (typeof HISTORY_VIEWS)[number]["id"];

function formatWhen(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

function shortVisitor(id: string | null) {
  if (!id) return null;
  return id.slice(0, 8);
}

function referrerLabel(referrer: string) {
  const value = referrer.trim();
  if (!value) return "Entrada direta";
  try {
    const url = new URL(value);
    return `${url.hostname}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return value;
  }
}

const CLICK_IDS = new Set([
  "fbclid",
  "gclid",
  "gbraid",
  "wbraid",
  "msclkid",
  "dclid",
  "ttclid",
]);

function shortValue(value: string) {
  return value.length > 42 ? `${value.slice(0, 42)}…` : value;
}

function joinPairs(pairs: Array<[string, string]>) {
  const utms = pairs.filter(([key]) => key.startsWith("utm_"));
  const visible = (utms.length > 0 ? utms : pairs.filter(([key]) => !CLICK_IDS.has(key)))
    .map(([key, value]) => `${key}=${shortValue(value)}`);
  return visible.join(" · ");
}

export function TrackingHistoryDialog({
  target,
  range,
  onClose,
}: {
  target: HistoryTarget;
  range: TrackingWindow;
  onClose: () => void;
}) {
  const titleId = useId();
  const mounted = useIsClient();
  const [data, setData] = useState<HistoryPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<HistoryView>("journeys");
  const requestKey =
    target.type === "page"
      ? `page:${target.path}:${range.from}:${range.to}`
      : `event:${target.name}:${target.origin ?? ""}:${range.from}:${range.to}`;
  const [seenRequestKey, setSeenRequestKey] = useState(requestKey);

  if (requestKey !== seenRequestKey) {
    setSeenRequestKey(requestKey);
    setData(null);
    setError(null);
    setLoading(true);
  }

  const isPage = target.type === "page";
  const value = isPage ? target.path : target.name;
  const periodLabel = formatRangeLabel(range.from, range.to);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  useEffect(() => {
    const params = new URLSearchParams({
      type: target.type,
      from: range.from,
      to: range.to,
    });
    if (target.type === "page") params.set("path", target.path);
    else {
      params.set("name", target.name);
      if (target.origin) params.set("origin", target.origin);
    }

    let cancelled = false;

    void fetch(`/api/tracking/history?${params.toString()}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        const body = (await response.json()) as HistoryPayload & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(body.error ?? "Não foi possível carregar o histórico.");
        }
        return body;
      })
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar o histórico.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [target, range.from, range.to]);

  const mediaOriginLabel =
    target.type === "event" && target.origin
      ? trackingMediaOriginLabel(target.origin)
      : null;

  const journeys = useMemo(() => {
    if (!data) return [];
    const source =
      data.journeyHits && data.journeyHits.length > 0
        ? data.journeyHits
        : data.hits;
    return buildVisitorJourneys(
      source,
      target.type === "event" ? { anchorEventName: target.name } : undefined,
    );
  }, [data, target]);

  const isConversionEvent =
    target.type === "event" && isSiteConversionEvent(target.name);

  const conversionVisitors = useMemo(() => {
    if (!data || !isConversionEvent) return null;
    return countDistinctVisitorsForEventHits(data.hits);
  }, [data, isConversionEvent]);

  const occurrenceSummary = useMemo(() => {
    if (!data) return null;
    if (isPage) {
      return `${formatNumber(data.total)} ${
        data.total === 1 ? "registro" : "registros"
      }`;
    }
    const occurrences = `${formatNumber(data.total)} ${
      data.total === 1 ? "ocorrência" : "ocorrências"
    }`;
    if (
      conversionVisitors !== null &&
      conversionVisitors < data.total
    ) {
      return `${occurrences} · ${formatNumber(conversionVisitors)} ${
        conversionVisitors === 1
          ? "visitante convertido"
          : "visitantes convertidos"
      }`;
    }
    if (conversionVisitors !== null) {
      return `${formatNumber(conversionVisitors)} ${
        conversionVisitors === 1
          ? "visitante convertido"
          : "visitantes convertidos"
      }`;
    }
    return occurrences;
  }, [data, conversionVisitors, isPage]);

  const dialog = (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[min(90dvh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-white/12 bg-[#121212] shadow-xl">
        <div className="border-b border-border px-4 py-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[9px] uppercase tracking-wider text-muted">
                {isPage ? "Histórico da página" : "Histórico do evento"}
              </p>
              <h2
                id={titleId}
                className="mt-0.5 truncate font-mono text-[12.5px] font-medium tracking-tight text-foreground"
              >
                {value}
              </h2>
              <p className="mt-0.5 text-[10.5px] leading-snug text-muted-foreground">
                {periodLabel}
                {mediaOriginLabel ? ` · ${mediaOriginLabel}` : null}
                {occurrenceSummary ? ` · ${occurrenceSummary}` : null}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-background/60 text-[11px] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
              aria-label="Fechar histórico"
            >
              ✕
            </button>
          </div>

          <div
            className="mt-2 inline-flex gap-0.5 rounded-md border border-border bg-background/60 p-px"
            role="tablist"
            aria-label="Modo de visualização do histórico"
          >
            {HISTORY_VIEWS.map((option) => {
              const selected = view === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setView(option.id)}
                  className={`rounded px-2 py-0.5 text-[10px] font-medium transition ${
                    selected
                      ? "bg-surface-elevated text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {option.label}
                  {option.id === "journeys" && data
                    ? ` (${formatNumber(journeys.length)})`
                    : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <p className="px-5 py-8 text-[12px] text-muted-foreground">
              Carregando histórico…
            </p>
          ) : error ? (
            <p className="px-5 py-8 text-[12px] text-negative">{error}</p>
          ) : !data || data.hits.length === 0 ? (
            <p className="px-5 py-8 text-[12px] text-muted-foreground">
              {isPage
                ? "Nenhum acesso nesta página no período."
                : "Nenhuma ocorrência deste evento no período."}
            </p>
          ) : view === "journeys" ? (
            <div className="space-y-2 p-3">
              {!isPage ? (
                <p className="px-1 pb-1 text-[10px] leading-snug text-muted-foreground">
                  {isConversionEvent ? (
                    <>
                      Conversão do site conta uma vez por visitante no período; a
                      aba Registros lista cada clique coletado.
                    </>
                  ) : (
                    <>
                      Cada card é uma sessão que registrou o evento{" "}
                      <span className="font-mono text-foreground">{value}</span>.
                      Passos anteriores (ex.: página) são o caminho até o disparo —
                      não significam outro evento.
                    </>
                  )}
                </p>
              ) : null}
              {journeys.length === 0 ? (
                <p className="px-1 text-[11px] text-muted-foreground">
                  Nenhuma jornada com este evento no período.
                </p>
              ) : (
                journeys.map((journey) => (
                  <VisitorJourneyCard key={journey.id} journey={journey} />
                ))
              )}
            </div>
          ) : (
            <ul>
              {data.hits.map((hit) => {
                const isPageview = hit.kind === "pageview";
                const isConversion =
                  !isPageview && isSiteConversionEvent(hit.name);
                const title = isPageview ? "Visita" : hit.name;
                const visitor = shortVisitor(hit.visitorId);
                return (
                  <li
                    key={hit.id}
                    className="border-b border-border-subtle px-4 py-2 last:border-b-0"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <p className="text-[11px] font-medium">{title}</p>
                        {isConversion ? (
                          <span className="rounded-full border border-positive/40 bg-positive/10 px-1.5 py-px font-mono text-[8.5px] uppercase tracking-wider text-positive">
                            Conversão do site
                          </span>
                        ) : null}
                      </div>
                      <p className="shrink-0 font-mono text-[9.5px] text-muted">
                        {formatWhen(hit.at)}
                      </p>
                    </div>
                    {isPage ? (
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {referrerLabel(hit.referrer)}
                      </p>
                    ) : (
                      <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                        {hit.path}
                      </p>
                    )}
                    {hit.properties.length > 0 ? (
                      <p className="mt-1 break-all text-[10px] text-foreground">
                        {joinPairs(hit.properties)}
                      </p>
                    ) : null}
                    {!isPageview &&
                    hit.properties.some(([key]) => key === "botao") ? (
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        Botão:{" "}
                        {
                          hit.properties.find(([key]) => key === "botao")?.[1]
                        }
                      </p>
                    ) : null}
                    {hit.params.length > 0 ? (
                      <p className="mt-0.5 break-all text-[10px] text-muted-foreground">
                        {joinPairs(hit.params)}
                      </p>
                    ) : null}
                    {visitor ? (
                      <p className="mt-1 font-mono text-[9px] text-muted">
                        visitante {visitor}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {data && data.total > data.hits.length ? (
          <p className="border-t border-border px-4 py-2 text-[9.5px] text-muted">
            Mostrando os {formatNumber(data.hits.length)} mais recentes de{" "}
            {formatNumber(data.total)}.
          </p>
        ) : null}
      </div>
    </div>
  );

  if (!mounted) return null;
  return createPortal(dialog, document.body);
}

export function TrackingHistoryTrigger({
  range,
  target,
  className,
  children,
  label,
}: {
  range: TrackingWindow;
  target: HistoryTarget;
  className?: string;
  children: ReactNode;
  label: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => setOpen(true)}
        aria-label={label}
      >
        {children}
      </button>
      {open ? (
        <TrackingHistoryDialog
          target={target}
          range={range}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

export function TrackingHistoryTableRow({
  range,
  target,
  label,
  children,
}: {
  range: TrackingWindow;
  target: HistoryTarget;
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  function onKeyDown(event: KeyboardEvent<HTMLTableRowElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setOpen(true);
    }
  }

  return (
    <>
      <tr
        className="cursor-pointer border-b border-border-subtle last:border-b-0 hover:bg-surface-elevated/60"
        tabIndex={0}
        role="button"
        aria-label={label}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
      >
        {children}
      </tr>
      {open ? (
        <TrackingHistoryDialog
          target={target}
          range={range}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
