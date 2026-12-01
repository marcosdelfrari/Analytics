"use client";

import Link from "next/link";
import { MetricCard } from "@/app/components/metric-card";
import { ReportPeriodToolbar } from "@/app/components/report-period-toolbar";
import {
  ReportsNavigationProvider,
  useReportsNavigation,
} from "@/app/components/reports-navigation-context";
import { SiteTrafficChart } from "@/app/components/site-traffic-chart";
import { formatNumber, formatPercent } from "@/lib/format";
import {
  daysInRange,
  formatRangeLabel,
  type ReportPeriod,
} from "@/lib/report-period";
import type { SiteTrackingAnalytics } from "@/lib/tracking-analytics-shared";

function formatPeriodSummary(tracking: SiteTrackingAnalytics) {
  const days = daysInRange(tracking.range.from, tracking.range.to);
  const daysLabel = days === 1 ? "1 dia" : `${days} dias`;
  return `${formatRangeLabel(tracking.range.from, tracking.range.to)} · ${daysLabel}`;
}

function DashboardHomeInner({
  period,
  siteTracking,
  showSetupLink = true,
}: {
  period: ReportPeriod;
  siteTracking: SiteTrackingAnalytics | null;
  showSetupLink?: boolean;
}) {
  const { navigationPending } = useReportsNavigation();

  if (!siteTracking?.ready) {
    return (
      <div className="mx-auto max-w-[1400px]">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-4 text-[12px] text-muted-foreground">
          <span>
            {showSetupLink
              ? "Instale o script de rastreamento para acompanhar o tráfego do site."
              : "Aguardando ativação do script de rastreamento no site."}
          </span>
          {showSetupLink ? (
            <Link
              href="/rastreamento"
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-[11px] font-medium text-foreground transition hover:bg-surface-elevated"
            >
              Configurar script →
            </Link>
          ) : null}
        </section>
      </div>
    );
  }

  const periodSummary = formatPeriodSummary(siteTracking);
  const { totals } = siteTracking;

  return (
    <div
      className={`mx-auto max-w-[1400px] space-y-4 transition-opacity ${
        navigationPending ? "opacity-75" : ""
      }`}
    >
      <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border bg-surface px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <ReportPeriodToolbar
            period={period}
            tracking={siteTracking}
            pathname="/dashboard"
            defaultDays={14}
          />
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3 text-[11px]">
          {showSetupLink ? (
            <Link
              href="/rastreamento"
              className="text-muted-foreground transition hover:text-foreground"
            >
              Script
            </Link>
          ) : null}
          <Link
            href="/relatorios"
            className="text-muted-foreground transition hover:text-foreground"
          >
            Tráfego detalhado →
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <MetricCard
          compact
          label="Visitantes"
          value={formatNumber(totals.visitors)}
        />
        <MetricCard
          compact
          label="Visualizações"
          value={formatNumber(totals.pageviews)}
        />
        <MetricCard
          compact
          label="Eventos"
          value={formatNumber(totals.events)}
        />
        <MetricCard
          compact
          label="Conversões"
          value={formatNumber(totals.conversions)}
          tone="positive"
        />
        <MetricCard
          compact
          label="Taxa de conversão"
          value={formatPercent(totals.conversionRate, 1)}
          tone="positive"
        />
      </section>

      <SiteTrafficChart
        points={siteTracking.points}
        title="Tráfego do site"
        periodLabel={periodSummary}
      />
    </div>
  );
}

export function DashboardHome({
  period,
  siteTracking,
  showSetupLink = true,
}: {
  period: ReportPeriod;
  siteTracking: SiteTrackingAnalytics | null;
  showSetupLink?: boolean;
}) {
  return (
    <ReportsNavigationProvider>
      <DashboardHomeInner
        period={period}
        siteTracking={siteTracking}
        showSetupLink={showSetupLink}
      />
    </ReportsNavigationProvider>
  );
}
