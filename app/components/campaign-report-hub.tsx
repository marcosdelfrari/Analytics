"use client";

import { useMemo, useState, useTransition } from "react";
import { CampaignGoogleAnalysis } from "@/app/components/campaign-google-analysis";
import { FractalInsightsPanel } from "@/app/components/fractal-insights-panel";
import { ReportsTabPanelSkeleton } from "@/app/components/loading-fallbacks";
import { PlatformLogo } from "@/app/components/platform-logo";
import { ReportPeriodToolbar } from "@/app/components/report-period-toolbar";
import {
  ReportsNavigationProvider,
  useReportsNavigation,
} from "@/app/components/reports-navigation-context";
import type { CampaignAnalysisView } from "@/lib/campaign-analysis/types";
import { buildFractalInsights } from "@/lib/fractal-insights";
import type { ReportPeriod } from "@/lib/report-period";
import type { SiteTrackingAnalytics } from "@/lib/tracking-analytics-shared";

export type AnalysisReportType = "fractal" | "google" | "meta";

function syncReportTypeInUrl(nextType: AnalysisReportType) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (nextType === "fractal") {
    url.searchParams.delete("tipo");
  } else {
    url.searchParams.set("tipo", nextType);
  }
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

const REPORT_CARDS: {
  id: AnalysisReportType;
  title: string;
  description: string;
  platform?: "google" | "meta";
  badge?: string;
}[] = [
  {
    id: "fractal",
    title: "Fractal",
    description: "Leitura, insights e ações com os dados do site.",
  },
  {
    id: "google",
    title: "Google Ads",
    description: "Cruza CSVs do Google Ads com os contatos do site.",
    platform: "google",
  },
  {
    id: "meta",
    title: "Meta Ads",
    description: "Análise de anúncios e contatos do Meta.",
    platform: "meta",
    badge: "Em breve",
  },
];

function AnalysisTypeCards({
  selected,
  onSelect,
  disabled,
}: {
  selected: AnalysisReportType;
  onSelect: (type: AnalysisReportType) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label="Tipo de relatório"
      className="grid gap-2.5 sm:grid-cols-3"
    >
      {REPORT_CARDS.map((card) => {
        const isSelected = selected === card.id;
        return (
          <button
            key={card.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            disabled={disabled}
            onClick={() => onSelect(card.id)}
            className={`group flex flex-col justify-between rounded-xl border px-3.5 py-3 text-left transition disabled:cursor-wait disabled:opacity-70 ${
              isSelected
                ? "border-foreground/45 bg-surface-elevated shadow-sm"
                : "border-border bg-surface hover:border-foreground/20 hover:bg-surface-elevated/40"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[13px] font-medium text-foreground">
                {card.platform ? (
                  <PlatformLogo platform={card.platform} size={15} />
                ) : (
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      isSelected ? "bg-foreground" : "bg-muted-foreground/50"
                    }`}
                  />
                )}
                {card.title}
              </span>
              {card.badge ? (
                <span className="rounded bg-border/60 px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                  {card.badge}
                </span>
              ) : isSelected ? (
                <span className="text-[10.5px] font-medium text-foreground">
                  Ativo
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">
              {card.description}
            </p>
          </button>
        );
      })}
    </div>
  );
}

function CampaignReportHubInner({
  initialReportType,
  period,
  tracking,
  campaignAnalysis,
  companyId,
}: {
  initialReportType: AnalysisReportType;
  period: ReportPeriod;
  tracking: SiteTrackingAnalytics | null;
  campaignAnalysis: CampaignAnalysisView;
  companyId: string | undefined;
}) {
  const { navigationPending } = useReportsNavigation();
  const [reportType, setReportType] =
    useState<AnalysisReportType>(initialReportType);
  const [tabPending, startTabTransition] = useTransition();

  const fractalInsights = useMemo(
    () => buildFractalInsights(tracking, "all"),
    [tracking],
  );

  function selectReportType(next: AnalysisReportType) {
    if (next === reportType) return;
    syncReportTypeInUrl(next);
    startTabTransition(() => setReportType(next));
  }

  const periodExtraQuery = useMemo(() => {
    if (reportType === "google") {
      const query: Record<string, string> = { tipo: "google" };
      if (campaignAnalysis.campaign) {
        query.campanha = campaignAnalysis.campaign;
      }
      return query;
    }
    if (reportType === "meta") {
      return { tipo: "meta" };
    }
    return undefined;
  }, [campaignAnalysis.campaign, reportType]);

  const panelLoading = navigationPending || tabPending;

  return (
    <div className="space-y-4">
      <div
        className={`space-y-3 transition-opacity ${
          navigationPending ? "opacity-80" : ""
        }`}
      >
        <AnalysisTypeCards
          selected={reportType}
          onSelect={selectReportType}
          disabled={panelLoading}
        />

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-border-subtle py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-medium text-muted">Período</span>
            <ReportPeriodToolbar
              period={period}
              tracking={tracking}
              pathname="/campanhas"
              extraQuery={periodExtraQuery}
            />
          </div>
        </div>
      </div>

      {reportType === "meta" ? (
        <section className="rounded-xl border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
            <h2 className="text-[12px] font-medium text-foreground">
              Meta Ads
            </h2>
            <span className="text-[11px] text-muted">Em breve</span>
          </div>
          <div className="px-4 py-5">
            <p className="text-[13px] font-medium text-foreground">
              Importação de relatórios do Meta Ads em desenvolvimento.
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              Você poderá enviar os CSVs do Gerenciador de Anúncios para cruzar
              investimento, cliques e contatos do site no mesmo formato da aba
              Google Ads.
            </p>
          </div>
        </section>
      ) : null}

      {reportType === "google" ? (
        <CampaignGoogleAnalysis
          companyId={companyId}
          baseAnalysis={campaignAnalysis}
          tracking={tracking}
          extraQuery={{ tipo: "google" }}
        />
      ) : null}

      {reportType === "fractal" ? (
        <div className={navigationPending ? "opacity-75 transition-opacity" : ""}>
          {panelLoading ? (
            <ReportsTabPanelSkeleton showTrafficSummary={false} />
          ) : (
            <FractalInsightsPanel report={fractalInsights} tracking={tracking} />
          )}
        </div>
      ) : null}
    </div>
  );
}

export function CampaignReportHub({
  initialReportType = "fractal",
  period,
  tracking,
  campaignAnalysis,
  companyId,
}: {
  initialReportType?: AnalysisReportType;
  period: ReportPeriod;
  tracking: SiteTrackingAnalytics | null;
  campaignAnalysis: CampaignAnalysisView;
  alignGooglePeriodHref?: string | null;
  companyId: string | undefined;
}) {
  return (
    <ReportsNavigationProvider>
      <CampaignReportHubInner
        initialReportType={initialReportType}
        period={period}
        tracking={tracking}
        campaignAnalysis={campaignAnalysis}
        companyId={companyId}
      />
    </ReportsNavigationProvider>
  );
}