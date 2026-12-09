import assert from "node:assert/strict";
import { test } from "node:test";
import { buildIntelligenceExportCsv } from "@/lib/campaign-analysis/export-intelligence";
import { aggregateGoogleAdsRows } from "@/lib/campaign-analysis/import-metrics";
import type { CampaignAnalysisView } from "@/lib/campaign-analysis/types";
import type { ParsedGoogleAdsImport } from "@/lib/campaign-analysis/types";

test("usa totais do CSV quando filtro de campanha não encontra linhas", () => {
  const source: ParsedGoogleAdsImport = {
    reportType: "campaign",
    fileName: "c.csv",
    currency: "BRL",
    periodFrom: "2026-11-15",
    periodTo: "2026-12-09",
    campaignNames: ["PESQ | Linha Estudantil | Leads"],
    rows: [
      {
        campaign: "PESQ | Linha Estudantil | Leads",
        spend: 1011.59,
        clicks: 312,
        impressions: 5147,
        conversions: 32,
      },
    ],
    totals: {
      spend: 1011.59,
      clicks: 312,
      impressions: 5147,
      conversions: 32,
    },
  };

  const result = aggregateGoogleAdsRows(source, "conciliacao_pagamentos");
  assert.equal(result.spend, 1011.59);
  assert.equal(result.clicks, 312);
  assert.equal(result.scopeRelaxed, true);
});

test("exportação CSV inclui seções principais", () => {
  const view = {
    demo: false,
    campaign: "Teste",
    campaignOptions: ["Teste"],
    trackingWindow: { from: "2026-11-15", to: "2026-12-09" },
    reportWindow: { from: "2026-11-15", to: "2026-12-09" },
    periodAligned: true,
    actionDateLabel: null,
    sources: { site: "ok", googleAds: "ok", commercial: "missing" },
    sourceLabels: { site: "", googleAds: "", commercial: "" },
    kpis: [],
    mediaDetails: {
      clicks: 1,
      impressions: 1,
      ctr: 1,
      cpc: 1,
      adsConversions: 1,
    },
    reading: { headline: "", summary: "", actions: [] },
    measured: [],
    keywords: [
      {
        keyword: "camisa",
        matchType: "ampla",
        spend: 10,
        impressions: 100,
        adClicks: 5,
        ctr: 5,
        cpc: 2,
        adsConversions: 1,
        costPerAdsConversion: 10,
        siteActions: null,
        costPerAction: null,
        situation: "no_tracker",
        situationLabel: "Sem rastreador",
      },
    ],
    contacts: [],
    validations: [],
    sourceComparison: { googleAds: null, site: null },
    imports: [
      {
        id: "1",
        fileName: "kw.csv",
        reportType: "keyword",
        periodLabel: "nov-dez",
        importedAt: "2026-12-09",
        campaignHint: "Teste",
      },
    ],
    spendCoverage: null,
    updatedAt: null,
  } satisfies CampaignAnalysisView;

  const csv = buildIntelligenceExportCsv(view);
  assert.match(csv, /Palavras-chave/);
  assert.match(csv, /camisa/);
});