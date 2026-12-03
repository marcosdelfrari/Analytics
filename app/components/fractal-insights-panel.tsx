"use client";

import { useMemo } from "react";
import Link from "next/link";
import { formatNumber, formatPercent } from "@/lib/format";
import {
  resolveTopUtmCampaigns,
  resolveTopUtmTerms,
} from "@/lib/fractal-utm-highlights";
import { FractalValueHighlights } from "@/app/components/fractal-value-highlights";
import {
  FRACTAL_STATUS_LABEL,
  type FractalActionTarget,
  type FractalInsightsReport,
} from "@/lib/fractal-insights";
import { buildFractalValueHighlights } from "@/lib/fractal-value-highlights";
import type {
  SiteTrackingAnalytics,
  UtmHighlightRow,
} from "@/lib/tracking-analytics-shared";
import { conversionRatePercent } from "@/lib/tracking-events";

const PRIORITY_LABEL: Record<
  FractalInsightsReport["actions"][number]["priority"],
  string
> = {
  high: "Prioridade",
  medium: "Ajuste",
  opportunity: "Oportunidade",
};

function statusBadgeClass(status: FractalInsightsReport["status"]) {
  switch (status) {
    case "strong":
      return "bg-positive/12 text-foreground ring-1 ring-positive/35";
    case "healthy":
      return "bg-surface-elevated text-foreground ring-1 ring-border";
    case "attention":
      return "bg-foreground/8 text-foreground ring-1 ring-border";
    default:
      return "bg-border/50 text-muted-foreground ring-1 ring-border";
  }
}

function UtmHighlightList({
  title,
  emptyMessage,
  footnote,
  rows,
  linkHref = "/relatorios",
  linkLabel = "Ver tráfego →",
  mono = false,
}: {
  title: string;
  emptyMessage: string;
  footnote?: string;
  rows: UtmHighlightRow[];
  linkHref?: string;
  linkLabel?: string;
  mono?: boolean;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
        <h3 className="text-[12px] font-medium text-foreground">{title}</h3>
        <Link
          href={linkHref}
          className="text-[11px] text-muted-foreground transition hover:text-foreground"
        >
          {linkLabel}
        </Link>
      </div>
      {rows.length > 0 ? (
        <ul className="divide-y divide-border-subtle">
          {rows.map((row) => (
            <li
              key={row.label}
              className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12px]"
            >
              <span
                className={`min-w-0 truncate text-foreground ${mono ? "font-mono text-[11.5px]" : ""}`}
                title={row.label}
              >
                {row.label}
              </span>
              <span className="shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                {formatNumber(row.pageviews)} vis. ·{" "}
                {formatNumber(row.conversions)} conv. ·{" "}
                {formatPercent(
                  conversionRatePercent(row.pageviews, row.conversions),
                  1,
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-4 text-[12px] text-muted-foreground">
          {emptyMessage}
        </p>
      )}
      {footnote ? (
        <p className="border-t border-border-subtle px-4 py-2 text-[11px] text-muted">
          {footnote}
        </p>
      ) : null}
    </section>
  );
}

function ActionAnchor({ target }: { target: FractalActionTarget }) {
  const href = target.kind === "link" ? target.href : "/relatorios";
  return (
    <Link
      href={href}
      className="shrink-0 text-[12px] text-muted-foreground transition hover:text-foreground"
    >
      {target.label} →
    </Link>
  );
}

export function FractalInsightsPanel({
  report,
  tracking,
}: {
  report: FractalInsightsReport;
  tracking: SiteTrackingAnalytics | null;
}) {
  const totals = tracking?.ready ? tracking.totals : null;
  const topEvents = tracking?.ready ? tracking.eventsByName.slice(0, 5) : [];
  const topPages = tracking?.ready ? tracking.byPath.slice(0, 5) : [];
  const topCampaigns = useMemo(
    () => (tracking?.ready ? resolveTopUtmCampaigns(tracking, 5) : []),
    [tracking],
  );
  const topTerms = useMemo(
    () => (tracking?.ready ? resolveTopUtmTerms(tracking, 5) : []),
    [tracking],
  );
  const valueHighlights = useMemo(
    () => buildFractalValueHighlights(tracking),
    [tracking],
  );

  return (
    <div className="space-y-4">
      {totals ? (
        <section className="grid grid-cols-2 divide-y divide-border-subtle rounded-xl border border-border bg-surface sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-3.5">
            <p className="text-[11px] text-muted">Visitas</p>
            <p className="mt-1 font-mono text-xl font-medium tracking-tight tabular-nums text-foreground">
              {formatNumber(totals.pageviews)}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-[11px] text-muted">Eventos</p>
            <p className="mt-1 font-mono text-xl font-medium tracking-tight tabular-nums text-foreground">
              {formatNumber(totals.events)}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-[11px] text-muted">Conversões</p>
            <p className="mt-1 font-mono text-xl font-medium tracking-tight tabular-nums text-foreground">
              {formatNumber(totals.conversions)}
            </p>
          </div>
          <div className="px-4 py-3.5">
            <p className="text-[11px] text-muted">Taxa de conversão</p>
            <p className="mt-1 font-mono text-xl font-medium tracking-tight tabular-nums text-foreground">
              {formatPercent(totals.conversionRate)}
            </p>
          </div>
        </section>
      ) : null}

      {valueHighlights.length > 0 ? (
        <FractalValueHighlights cards={valueHighlights} />
      ) : null}

      <section className="rounded-xl border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border-subtle px-4 py-2.5">
          <div className="min-w-0">
            <h2 className="text-[12px] font-medium text-foreground">
              Pontos de atenção
            </h2>
            <p className="mt-0.5 text-[11px] text-muted">{report.headline}</p>
          </div>
          <span
            className={`shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-medium ${statusBadgeClass(report.status)}`}
          >
            {FRACTAL_STATUS_LABEL[report.status]}
          </span>
        </div>

        <ul className="divide-y divide-border-subtle">
          {report.actions.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <p className="text-[13px] font-medium text-foreground">
                    {item.title}
                  </p>
                  <span className="text-[11px] text-muted">
                    {PRIORITY_LABEL[item.priority]}
                  </span>
                </div>
                <p className="text-[12px] leading-relaxed text-muted-foreground">
                  <span className="font-mono text-[11.5px] text-foreground/85">
                    {item.metric}
                  </span>
                  {" · "}
                  {item.step}
                </p>
              </div>

              {item.target ? <ActionAnchor target={item.target} /> : null}
            </li>
          ))}
        </ul>
      </section>

      {report.observations.length > 0 ? (
        <section className="rounded-xl border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
            <h2 className="text-[12px] font-medium text-foreground">Insights</h2>
            <span className="font-mono text-[11px] text-muted">
              {report.observations.length}
            </span>
          </div>
          <ul className="divide-y divide-border-subtle">
            {report.observations.map((item) => (
              <li key={item.id} className="px-4 py-3">
                <p className="text-[12.5px] font-medium text-foreground">
                  {item.title}
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                  {item.detail}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-xl border border-border bg-surface">
        <div className="border-b border-border-subtle px-4 py-2.5">
          <h2 className="text-[12px] font-medium text-foreground">
            Leitura do período
          </h2>
        </div>
        <div className="space-y-1.5 px-4 py-3.5">
          <p className="text-[14px] font-medium leading-snug text-foreground">
            {report.reading.headline}
          </p>
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            {report.reading.summary}
          </p>
        </div>
      </section>

      {tracking?.ready ? (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-xl border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
              <h3 className="text-[12px] font-medium text-foreground">
                Eventos registrados
              </h3>
              <Link
                href="/relatorios"
                className="text-[11px] text-muted-foreground transition hover:text-foreground"
              >
                Ver tráfego →
              </Link>
            </div>
            {topEvents.length > 0 ? (
              <ul className="divide-y divide-border-subtle">
                {topEvents.map((event) => (
                  <li
                    key={event.name}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12px]"
                  >
                    <span className="truncate text-foreground">
                      {event.name}
                    </span>
                    <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-muted-foreground">
                      {formatNumber(event.count)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-4 text-[12px] text-muted-foreground">
                Nenhum evento no período.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
              <h3 className="text-[12px] font-medium text-foreground">
                Páginas mais acessadas
              </h3>
            </div>
            {topPages.length > 0 ? (
              <ul className="divide-y divide-border-subtle">
                {topPages.map((page) => (
                  <li
                    key={page.path}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12px]"
                  >
                    <span className="truncate font-mono text-[11.5px] text-foreground">
                      {page.path}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                      {formatNumber(page.pageviews)} vis. ·{" "}
                      {formatNumber(page.conversions ?? 0)} conv.
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-4 text-[12px] text-muted-foreground">
                Nenhuma página registrada no período.
              </p>
            )}
          </section>

          <UtmHighlightList
            title="Melhores campanhas (UTM)"
            emptyMessage="Nenhuma campanha identificada. Use utm_campaign nos links dos anúncios."
            footnote="Ordenado por conversões e visitas no período."
            rows={topCampaigns}
            linkLabel="Ver UTMs →"
          />

          <UtmHighlightList
            title="Termos mais acessados (utm_term)"
            emptyMessage="Nenhum termo no período. Inclua utm_term nos links (palavra-chave, criativo, etc.)."
            footnote="Útil para cruzar com a aba Google Ads."
            rows={topTerms}
            linkLabel="Ver UTMs →"
            mono
          />
        </div>
      ) : null}
    </div>
  );
}