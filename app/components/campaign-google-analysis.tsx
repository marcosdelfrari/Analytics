"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { CampaignAnalysisPanel } from "@/app/components/campaign-analysis-panel";
import { buildCampaignAnalysis } from "@/lib/campaign-analysis/build";
import {
  clearLocalCampaignImports,
  localImportsForBuild,
  saveLocalCampaignImport,
} from "@/lib/campaign-analysis/local-imports";
import { parseGoogleAdsCsv } from "@/lib/campaign-analysis/parse-google-ads-csv";
import type { CampaignAnalysisView } from "@/lib/campaign-analysis/types";
import { formatRangeLabel } from "@/lib/report-period";
import type { SiteTrackingAnalytics } from "@/lib/tracking-analytics-shared";

const SLOT_LABEL: Record<"ad" | "keyword", string> = {
  ad: "Anúncios",
  keyword: "Palavras-chave",
};

type StagedFiles = {
  ad: File | null;
  keyword: File | null;
};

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
  const [staged, setStaged] = useState<StagedFiles>({ ad: null, keyword: null });
  const [generated, setGenerated] = useState(baseAnalysis.demo);
  const [generating, startGenerate] = useTransition();
  const [flash, setFlash] = useState<string | null>(null);

  const bumpImports = useCallback(() => {
    setImportTick((n) => n + 1);
  }, []);

  useEffect(() => {
    bumpImports();
  }, [bumpImports]);

  const savedImports = useMemo(() => {
    if (!companyId || baseAnalysis.demo) return [];
    void importTick;
    return localImportsForBuild(companyId);
  }, [baseAnalysis.demo, companyId, importTick]);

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

    const campaign =
      baseAnalysis.campaign && campaignOptions.includes(baseAnalysis.campaign)
        ? baseAnalysis.campaign
        : campaignOptions[0] ?? "";

    const updatedAt =
      savedImports.length > 0
        ? savedImports.reduce(
            (latest, item) =>
              item.createdAt > latest ? item.createdAt : latest,
            savedImports[0]!.createdAt,
          )
        : null;

    return buildCampaignAnalysis({
      demo: false,
      campaign,
      campaignOptions,
      trackingWindow: baseAnalysis.trackingWindow,
      tracking,
      imports: savedImports,
      contacts: baseAnalysis.contacts,
      updatedAt,
    });
  }, [baseAnalysis, companyId, savedImports, tracking]);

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

  const handleStageFile = useCallback((file: File, slot: "ad" | "keyword") => {
    setFlash(null);
    setStaged((prev) => ({ ...prev, [slot]: file }));
  }, []);

  const handleClear = useCallback(() => {
    if (companyId && !baseAnalysis.demo) {
      clearLocalCampaignImports(companyId);
    }
    setStaged({ ad: null, keyword: null });
    setGenerated(false);
    setFlash(null);
    bumpImports();
  }, [baseAnalysis.demo, bumpImports, companyId]);

  const handleGenerate = useCallback(() => {
    if (baseAnalysis.demo) {
      setGenerated(true);
      return;
    }
    if (!companyId) return;

    const pendingSlots: Array<["ad" | "keyword", File]> = [];
    if (staged.ad) pendingSlots.push(["ad", staged.ad]);
    if (staged.keyword) pendingSlots.push(["keyword", staged.keyword]);

    if (pendingSlots.length === 0 && savedImports.length === 0) {
      setFlash("Selecione pelo menos um CSV do Google Ads para gerar o relatório.");
      return;
    }

    startGenerate(async () => {
      setFlash(null);
      try {
        let detectedCampaign: string | null = null;
        const notes: string[] = [];

        for (const [slot, file] of pendingSlots) {
          const raw = await file.text();
          if (!raw.trim()) {
            setFlash(`O arquivo de ${SLOT_LABEL[slot]} está vazio.`);
            return;
          }
          const parsed = parseGoogleAdsCsv(file.name, raw, slot);
          if (parsed.reportType === "unknown") {
            setFlash(
              `Colunas não reconhecidas em ${file.name}. Exporte o relatório de ${SLOT_LABEL[slot]} do Google Ads.`,
            );
            return;
          }
          saveLocalCampaignImport({
            companyId,
            slot,
            fileName: file.name,
            parsed,
            campaignHint: baseAnalysis.campaign,
          });
          if (!detectedCampaign && parsed.campaignNames[0]) {
            detectedCampaign = parsed.campaignNames[0];
          }
          const period =
            parsed.periodFrom && parsed.periodTo
              ? formatRangeLabel(parsed.periodFrom, parsed.periodTo)
              : null;
          notes.push(
            period ? `${SLOT_LABEL[slot]} (${period})` : SLOT_LABEL[slot],
          );
        }

        setStaged({ ad: null, keyword: null });
        bumpImports();
        setGenerated(true);

        if (notes.length > 0) {
          setFlash(`Relatório atualizado · ${notes.join(" · ")}`);
        }

        if (detectedCampaign && detectedCampaign !== baseAnalysis.campaign) {
          const url = new URL(window.location.href);
          url.searchParams.set("campanha", detectedCampaign);
          if (extraQuery) {
            for (const [k, v] of Object.entries(extraQuery)) {
              url.searchParams.set(k, v);
            }
          }
          router.replace(`${url.pathname}?${url.searchParams.toString()}`);
        }
      } catch {
        setFlash("Não foi possível ler o arquivo selecionado.");
      }
    });
  }, [
    baseAnalysis.campaign,
    baseAnalysis.demo,
    bumpImports,
    companyId,
    extraQuery,
    router,
    savedImports.length,
    staged.ad,
    staged.keyword,
  ]);

  const hasAnyFile =
    Boolean(staged.ad || staged.keyword) ||
    savedImports.length > 0 ||
    baseAnalysis.demo;

  return (
    <CampaignAnalysisPanel
      view={view}
      alignPeriodHref={alignPeriodHref}
      embedded
      extraQuery={extraQuery}
      reportReady={generated}
      localCsvImport={{
        enabled: Boolean(companyId) && !baseAnalysis.demo,
        stagedNames: {
          ad: staged.ad?.name ?? null,
          keyword: staged.keyword?.name ?? null,
        },
        hasPending: Boolean(staged.ad || staged.keyword),
        canGenerate: hasAnyFile,
        onFile: handleStageFile,
        onGenerate: handleGenerate,
        onClear: savedImports.length > 0 || Boolean(staged.ad || staged.keyword) ? handleClear : undefined,
        busy: generating,
        flash,
      }}
    />
  );
}