"use client";

import { ReportPeriodCalendar } from "@/app/components/report-period-calendar";
import { ReportPeriodSelect } from "@/app/components/report-period-select";
import { formatRangeLabel, type ReportPeriod } from "@/lib/report-period";
import type { SiteTrackingAnalytics } from "@/lib/tracking-analytics-shared";

/** Seletor de período + calendário, sempre no mesmo bloco (barra superior das abas). */
export function ReportPeriodToolbar({
  period,
  tracking,
  pathname = "/relatorios",
  extraQuery,
  defaultDays,
}: {
  period: ReportPeriod;
  tracking: SiteTrackingAnalytics | null;
  pathname?: string;
  extraQuery?: Record<string, string>;
  defaultDays?: number;
}) {
  return (
    <>
      <ReportPeriodSelect
        period={period}
        plain
        pathname={pathname}
        extraQuery={extraQuery}
        defaultDays={defaultDays}
      />
      {tracking?.ready ? (
        <ReportPeriodCalendar
          label={formatRangeLabel(tracking.range.from, tracking.range.to)}
          from={tracking.range.from}
          to={tracking.range.to}
          pathname={pathname}
          extraQuery={extraQuery}
        />
      ) : null}
    </>
  );
}