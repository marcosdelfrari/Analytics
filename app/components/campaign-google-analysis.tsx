"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { CampaignIntelligencePanel } from "@/app/components/campaign-intelligence-panel";
import { campaignsMatch } from "@/lib/campaign-analysis/campaign-match";
import { buildCampaignAnalysis } from "@/lib/campaign-analysis/build";
import {
  clearCampaignImports,
  importsForBuild,
  migrateLegacyLocalStorage,
  readCampaignImports,
  readInsightFollowUps,
  saveInsightFollowUp,
  upsertCampaignImports,
} from "@/lib/campaign-analysis/import-storage";
import type { CampaignAnalysisView } from "@/lib/campaign-analysis/types";
import type { SiteTrackingAnalytics } from "@/lib/tracking-analytics-shared";

export function CampaignGoogleAnalysis({
  companyId,
  baseAnalysis,
  tracking,
  extraQuery,
}: {
  companyId: string | undefined;
  baseAnalysis: CampaignAnalysisView;
  tracking: SiteTrackingAnalytics | null;
  extraQuery?: Record<string, string>;
}) {
  const router = useRouter();
  const [importTick, setImportTick] = useState(0);
  const [followUpTick, setFollowUpTick] = useState(0);
  const [records, setRecords] = useState<
    Awaited<ReturnType<typeof readCampaignImports>>
  >([]);
  const [followUps, setFollowUps] = useState<
    Awaited<ReturnType<typeof readInsightFollowUps>>
  >({});
  const [busy, startBusy] = useTransition();

  const reload = useCallback(async () => {
    if (!companyId || baseAnalysis.demo) return;
    await migrateLegacyLocalStorage(companyId);
    const [imports, states] = await Promise.all([
      readCampaignImports(companyId),
      readInsightFollowUps(companyId),
    ]);
    setRecords(imports);
    setFollowUps(states);
    setImportTick((n) => n + 1);
  }, [baseAnalysis.demo, companyId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const savedImports = useMemo(() => {
    if (!companyId || baseAnalysis.demo) return [];
    void importTick;
    return importsForBuild(records);
  }, [baseAnalysis.demo, companyId, importTick, records]);

  const view = useMemo(() => {
    if (!companyId || baseAnalysis.demo) {
      return baseAnalysis;
    }
    const fromImports = savedImports
      .map((item) => item.campaignName)
      .filter(Boolean);
    const campaignOptions = [
      ...new Set([...baseAnalysis.campaignOptions, ...fromImports]),
    ].sort((a, b) => a.localeCompare(b, "pt-BR"));

    const importCampaign =
      savedImports.find((i) => i.reportType === "campaign")?.parsed
        .campaignNames[0] ??
      savedImports.find((i) => i.campaignName)?.campaignName ??
      "";

    let campaign =
      baseAnalysis.campaign && campaignOptions.includes(baseAnalysis.campaign)
        ? baseAnalysis.campaign
        : campaignOptions[0] ?? "";

    if (
      importCampaign &&
      savedImports.length > 0 &&
      !campaignsMatch(campaign, importCampaign)
    ) {
      campaign = importCampaign;
    }

    const updatedAt =
      savedImports.length > 0
        ? savedImports.reduce(
            (latest, item) =>
              item.createdAt > latest ? item.createdAt : latest,
            savedImports[0]!.createdAt,
          )
        : null;

    void followUpTick;

    return buildCampaignAnalysis({
      demo: false,
      campaign,
      campaignOptions,
      trackingWindow: baseAnalysis.trackingWindow,
      tracking,
      imports: savedImports,
      contacts: baseAnalysis.contacts,
      updatedAt,
      insightFollowUps: followUps,
    });
  }, [
    baseAnalysis,
    companyId,
    followUpTick,
    followUps,
    savedImports,
    tracking,
  ]);

  const alignPeriodHref =
    view.reportWindow && !view.periodAligned
      ? (() => {
          const query = new URLSearchParams();
          query.set("tipo", "google");
          query.set("de", view.reportWindow!.from);
          query.set("ate", view.reportWindow!.to);
          if (view.campaign) query.set("campanha", view.campaign);
          return `/campanhas?${query.toString()}`;
        })()
      : null;

  const handleImport = useCallback(
    async (
      files: Array<{
        fileName: string;
        parsed: import("@/lib/campaign-analysis/types").ParsedGoogleAdsImport;
      }>,
    ) => {
      if (!companyId) return;
      startBusy(async () => {
        await upsertCampaignImports({
          companyId,
          items: files.map((file) => ({
            fileName: file.fileName,
            parsed: file.parsed,
            campaignHint: baseAnalysis.campaign,
          })),
        });

        const detected =
          files.find((f) => f.parsed.campaignNames[0])?.parsed.campaignNames[0] ??
          null;
        await reload();

        if (detected && detected !== baseAnalysis.campaign) {
          const url = new URL(window.location.href);
          url.searchParams.set("campanha", detected);
          if (extraQuery) {
            for (const [k, v] of Object.entries(extraQuery)) {
              url.searchParams.set(k, v);
            }
          }
          router.replace(`${url.pathname}?${url.searchParams.toString()}`);
        }
      });
    },
    [baseAnalysis.campaign, companyId, extraQuery, reload, router],
  );

  const handleClear = useCallback(() => {
    if (!companyId) return;
    startBusy(async () => {
      await clearCampaignImports(companyId);
      await reload();
    });
  }, [companyId, reload]);

  const handleFollowUp = useCallback(
    (
      insightId: string,
      state: import("@/lib/campaign-analysis/types").CampaignInsight["followUp"],
    ) => {
      if (!companyId) return;
      void saveInsightFollowUp({
        companyId,
        insightId,
        followUp: state,
      }).then(() => {
        setFollowUpTick((n) => n + 1);
        void reload();
      });
    },
    [companyId, reload],
  );

  const existing = savedImports.map((item) => ({
    reportType: item.reportType,
    periodFrom: item.periodFrom,
    periodTo: item.periodTo,
    campaignName: item.campaignName,
  }));

  return (
    <CampaignIntelligencePanel
        view={view}
        alignPeriodHref={alignPeriodHref}
        companyId={companyId}
        importProps={{
          existing,
          busy,
          onImport: handleImport,
          onClear: handleClear,
          onFollowUp: handleFollowUp,
        }}
      />
  );
}