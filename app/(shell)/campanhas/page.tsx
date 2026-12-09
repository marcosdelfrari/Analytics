import { Suspense } from "react";
import { connection } from "next/server";
import { AppShellMain } from "@/app/components/app-shell";
import {
  CampaignReportHub,
  type AnalysisReportType,
} from "@/app/components/campaign-report-hub";
import { CampaignsLoadingFallback } from "@/app/components/loading-fallbacks";
import { RefreshReportsButton } from "@/app/components/refresh-reports-button";
import { loadClientAnalytics } from "@/lib/analytics";
import {
  campaignAnalysisPeriodFromSearch,
  loadCampaignAnalysis,
} from "@/lib/campaign-analysis/load";
import { clientSubtitle, getClientPageContext } from "@/lib/client-page";

type CampaignsSearchParams = {
  dias?: string;
  de?: string;
  ate?: string;
  tipo?: string;
  campanha?: string;
};

function parseReportType(raw?: string): AnalysisReportType {
  if (raw === "google" || raw === "meta" || raw === "fractal") {
    return raw;
  }
  return "fractal";
}

async function CampaignsPageContent({
  searchParams,
}: {
  searchParams: Promise<CampaignsSearchParams>;
}) {
  await connection();
  const params = await searchParams;
  const period = campaignAnalysisPeriodFromSearch(params);
  const initialReportType = parseReportType(params.tipo);
  const { planActive, clientId, title } = await getClientPageContext();

  const [analytics, analysis] = await Promise.all([
    loadClientAnalytics(clientId, planActive, period),
    loadCampaignAnalysis({
      companyId: clientId,
      planActive,
      period,
      campaign: params.campanha,
    }),
  ]);

  const alignGooglePeriodHref =
    analysis.reportWindow && !analysis.periodAligned
      ? (() => {
          const query = new URLSearchParams();
          query.set("tipo", "google");
          query.set("de", analysis.reportWindow!.from);
          query.set("ate", analysis.reportWindow!.to);
          if (analysis.campaign) query.set("campanha", analysis.campaign);
          return `/campanhas?${query.toString()}`;
        })()
      : null;

  return (
    <AppShellMain
      title={title}
      subtitle={clientSubtitle(
        planActive,
        analysis.demo ? "Demonstração · inteligência" : "Inteligência",
      )}
      planActive={planActive}
      headerActions={<RefreshReportsButton />}
    >
      <CampaignReportHub
        initialReportType={initialReportType}
        period={period}
        tracking={analytics.siteTracking}
        campaignAnalysis={analysis}
        alignGooglePeriodHref={alignGooglePeriodHref}
        companyId={clientId}
      />
    </AppShellMain>
  );
}

export default function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<CampaignsSearchParams>;
}) {
  return (
    <Suspense fallback={<CampaignsLoadingFallback />}>
      <CampaignsPageContent searchParams={searchParams} />
    </Suspense>
  );
}
