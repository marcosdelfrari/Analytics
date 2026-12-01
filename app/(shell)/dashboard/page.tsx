import { Suspense } from "react";
import { connection } from "next/server";
import { AppShellMain } from "@/app/components/app-shell";
import { DashboardHome } from "@/app/components/dashboard-home";
import { DashboardLoadingFallback } from "@/app/components/loading-fallbacks";
import { RefreshReportsButton } from "@/app/components/refresh-reports-button";
import { loadClientAnalytics } from "@/lib/analytics";
import { clientSubtitle, getClientPageContext } from "@/lib/client-page";
import { canRegisterResources } from "@/lib/organization-access";
import {
  formatRangeLabel,
  localDateKey,
  parseReportPeriod,
  type ReportPeriod,
} from "@/lib/report-period";

type DashboardSearchParams = {
  dias?: string;
  de?: string;
  ate?: string;
};

function resolveDashboardPeriod(params: DashboardSearchParams): ReportPeriod {
  if (params.dias !== undefined || (params.de && params.ate)) {
    return parseReportPeriod(params, localDateKey());
  }
  return { kind: "days", days: 14 };
}

async function DashboardPageContent({
  searchParams,
}: {
  searchParams: Promise<DashboardSearchParams>;
}) {
  await connection();
  const params = await searchParams;
  const period = resolveDashboardPeriod(params);
  const { planActive, clientId, title, session } = await getClientPageContext();
  const analytics = await loadClientAnalytics(
    clientId,
    planActive,
    period,
    "overview",
  );
  const showSetupLink = !session || canRegisterResources(session);
  const periodLabel = analytics.siteTracking?.ready
    ? formatRangeLabel(
        analytics.siteTracking.range.from,
        analytics.siteTracking.range.to,
      )
    : "Tráfego do site";

  return (
    <AppShellMain
      title={title}
      subtitle={clientSubtitle(planActive, periodLabel)}
      planActive={planActive}
      headerActions={<RefreshReportsButton />}
    >
      <DashboardHome
        period={period}
        siteTracking={analytics.siteTracking}
        showSetupLink={showSetupLink}
      />
    </AppShellMain>
  );
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<DashboardSearchParams>;
}) {
  return (
    <Suspense fallback={<DashboardLoadingFallback />}>
      <DashboardPageContent searchParams={searchParams} />
    </Suspense>
  );
}
