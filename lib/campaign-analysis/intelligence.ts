import {
  buildCampaignHierarchy,
  buildLocationRows,
  fractalOverview,
  googleOverviewFromImports,
  intersectionWindow,
  keywordSourceImport,
  spendSourceImport,
} from "@/lib/campaign-analysis/aggregate";
import { aggregateGoogleAdsRows } from "@/lib/campaign-analysis/import-metrics";
import { campaignsMatch } from "@/lib/campaign-analysis/campaign-match";
import {
  keywordRowsForInsights,
  buildCampaignInsights,
} from "@/lib/campaign-analysis/insights-engine";
import { keywordsFromImport } from "@/lib/campaign-analysis/parse-google-ads-csv";
import type {
  AttributionCoverage,
  CampaignIntelligenceMeta,
  JourneyAnalytics,
  JourneyFunnelStep,
  OverviewChartSeries,
} from "@/lib/campaign-analysis/types";
import type { ContactActionRow } from "@/lib/campaign-analysis/types";
import type { SiteTrackingAnalytics } from "@/lib/tracking-analytics-shared";
import type { TrackingWindow } from "@/lib/report-period";
import type { InsightFollowUpState } from "@/lib/campaign-analysis/import-storage";
import { formatExpiresIn } from "@/lib/campaign-analysis/import-storage";
type StoredImport = {
  parsed: import("@/lib/campaign-analysis/types").ParsedGoogleAdsImport;
  periodFrom: string | null;
  periodTo: string | null;
  expiresAt?: string;
  importedAt: Date;
};

function reportWindow(imports: StoredImport[]): TrackingWindow | null {
  const dates = imports
    .flatMap((item) => [item.periodFrom, item.periodTo])
    .filter((value): value is string => Boolean(value));
  if (dates.length === 0) return null;
  const sorted = [...dates].sort();
  return { from: sorted[0]!, to: sorted[sorted.length - 1]! };
}

function buildAttributionCoverage(
  contacts: ContactActionRow[],
  campaign: string,
): AttributionCoverage {
  let contactsWithOrigin = 0;
  let contactsWithoutOrigin = 0;
  let contactsAttributedToCampaign = 0;
  let contactsWeakAdOrKeyword = 0;

  for (const contact of contacts) {
    const utmCampaign =
      contact.attribution.find(([key]) => key === "utm_campaign")?.[1] ?? "";
    const utmSource =
      contact.attribution.find(([key]) => key === "utm_source")?.[1] ?? "";
    const utmTerm =
      contact.attribution.find(([key]) => key === "utm_term")?.[1] ?? "";

    if (!utmSource && !utmCampaign) {
      contactsWithoutOrigin += 1;
      continue;
    }
    contactsWithOrigin += 1;

    if (campaign.trim() && campaignsMatch(campaign, utmCampaign)) {
      contactsAttributedToCampaign += 1;
    }

    if (!utmTerm || utmTerm === "—") {
      contactsWeakAdOrKeyword += 1;
    }
  }

  return {
    contactsWithOrigin,
    contactsWithoutOrigin,
    contactsAttributedToCampaign,
    contactsWeakAdOrKeyword,
    attributionRule: "Último toque via utm_campaign / utm_term registrados no hit",
  };
}

function eventCount(
  tracking: SiteTrackingAnalytics,
  pattern: RegExp,
) {
  return tracking.eventsByName
    .filter((row) => pattern.test(row.name))
    .reduce((sum, row) => sum + row.count, 0);
}

function buildFunnel(
  tracking: SiteTrackingAnalytics | null,
  contacts: ContactActionRow[],
): JourneyFunnelStep[] {
  if (!tracking?.ready) return [];

  const landings =
    tracking.byPath.reduce((sum, row) => sum + row.landings, 0) ||
    tracking.totals.pageviews;
  const contentViews = eventCount(tracking, /visualiz|view|scroll|copy|leu/i);
  const interactions = eventCount(
    tracking,
    /interag|interação|interacao|card|modelo|clicou/i,
  );
  const ctaClicks = eventCount(
    tracking,
    /whatsapp|cta|botao|botão|falar|orcamento|orçamento/i,
  );
  const whatsappHits = contacts.filter((row) => row.kind === "whatsapp").length;
  const formHits = contacts.filter((row) => row.kind === "form").length;
  const contactsCount =
    whatsappHits + formHits > 0
      ? whatsappHits + formHits
      : ctaClicks;

  const candidates: Array<{ id: string; label: string; count: number }> = [
    { id: "landing", label: "Entrada na landing page", count: landings },
    { id: "content", label: "Visualização de conteúdo", count: contentViews },
    { id: "interaction", label: "Interação relevante", count: interactions },
    { id: "cta", label: "Clique em CTA", count: ctaClicks },
    {
      id: "contact",
      label: "Clique no WhatsApp / ação no site",
      count: contactsCount,
    },
  ];

  const steps = candidates.filter(
    (step, index) =>
      step.count > 0 || index === 0 || step.id === "contact",
  );

  return steps.map((step, index) => {
    const prev = index > 0 ? steps[index - 1]!.count : null;
    const rateFromPrevious =
      prev && prev > 0 ? (step.count / prev) * 100 : null;
    const dropOff =
      prev !== null && prev > 0 ? Math.max(0, prev - step.count) : null;
    return {
      id: step.id,
      label: step.label,
      count: step.count,
      rateFromPrevious,
      dropOff,
    };
  });
}

function buildOverviewCharts(input: {
  google: ReturnType<typeof googleOverviewFromImports>;
  fractal: ReturnType<typeof fractalOverview>;
  campaignRows: ReturnType<typeof buildCampaignHierarchy>;
}): OverviewChartSeries {
  const spendVsContacts =
    input.google.spend !== null || input.fractal.whatsappClicks !== null
      ? {
          spend: input.google.spend,
          contacts: input.fractal.whatsappClicks,
        }
      : null;

  const campaignEfficiency = input.campaignRows
    .map((row) => ({
      name: row.name,
      spend: row.spend,
      costPerContact: row.costPerContact,
      contacts: row.trackedContacts,
    }))
    .filter((row) => row.spend > 0)
    .sort((a, b) => {
      const aCost = a.costPerContact ?? Number.POSITIVE_INFINITY;
      const bCost = b.costPerContact ?? Number.POSITIVE_INFINITY;
      return aCost - bCost;
    })
    .slice(0, 8);

  const spendTotal = input.campaignRows.reduce((sum, row) => sum + row.spend, 0);
  const spendDistribution = input.campaignRows
    .filter((row) => row.spend > 0)
    .map((row) => ({
      name: row.name,
      spend: row.spend,
      share: spendTotal > 0 ? (row.spend / spendTotal) * 100 : 0,
    }))
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 8);

  return { spendVsContacts, campaignEfficiency, spendDistribution };
}

function buildJourneyAnalytics(
  tracking: SiteTrackingAnalytics | null,
): JourneyAnalytics {
  if (!tracking?.ready) {
    return { topPaths: [], topEvents: [], medianMinutesToContact: null };
  }

  const topPaths = [...tracking.byPath]
    .sort((a, b) => b.pageviews - a.pageviews)
    .slice(0, 8)
    .map((row) => ({
      path: row.path,
      pageviews: row.pageviews,
      conversions: row.conversions ?? 0,
    }));

  const topEvents = [...tracking.eventsByName]
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    topPaths,
    topEvents,
    medianMinutesToContact: null,
  };
}

export function buildIntelligenceLayer(input: {
  imports: StoredImport[];
  campaign: string;
  trackingWindow: TrackingWindow;
  tracking: SiteTrackingAnalytics | null;
  contacts: ContactActionRow[];
  keywords: import("@/lib/campaign-analysis/types").KeywordAnalysisRow[];
  contactCount: number | null;
  followUps: InsightFollowUpState;
  periodAligned: boolean;
}) {
  const parsedImports = input.imports.map((item) => item.parsed);
  const reportRange = reportWindow(input.imports);
  const intersection = intersectionWindow(reportRange, input.trackingWindow);
  const aligned =
    input.periodAligned &&
    Boolean(intersection) &&
    (!reportRange ||
      (intersection!.from >= reportRange.from &&
        intersection!.to <= reportRange.to));

  const google = googleOverviewFromImports(parsedImports, input.campaign);
  const spendSource = spendSourceImport(parsedImports);
  const scopeRelaxed = spendSource
    ? aggregateGoogleAdsRows(spendSource, input.campaign).scopeRelaxed
    : false;

  const siteActions = {
    whatsapp: input.contacts.filter((c) => c.kind === "whatsapp").length,
    form: input.contacts.filter((c) => c.kind === "form").length,
  };

  const fractal = fractalOverview(
    input.tracking,
    input.campaign,
    google.spend,
    aligned,
    siteActions,
  );

  const campaignRows = buildCampaignHierarchy(
    parsedImports,
    input.campaign,
    input.tracking,
    aligned,
    siteActions,
  );
  const locationRows = buildLocationRows(parsedImports);

  const keywordImport = keywordSourceImport(parsedImports);
  const keywordImportRows = keywordImport
    ? keywordRowsForInsights(keywordsFromImport(keywordImport.rows))
    : [];

  const insights = buildCampaignInsights({
    keywords: input.keywords,
    keywordImportRows,
    campaignRows,
    spend: google.spend,
    adsConversions: google.adsConversions,
    contactCount: input.contactCount,
    periodAligned: aligned,
    followUps: input.followUps,
  });

  const latestImport = input.imports.reduce<Date | null>((latest, item) => {
    if (!latest || item.importedAt > latest) return item.importedAt;
    return latest;
  }, null);

  const expiresAt =
    input.imports
      .map((item) => item.expiresAt)
      .filter(Boolean)
      .sort()
      .pop() ?? null;

  const expired = expiresAt ? Date.parse(expiresAt) <= Date.now() : false;

  const meta: CampaignIntelligenceMeta = {
    importedAt: latestImport?.toISOString() ?? null,
    expiresAt,
    expiresInLabel: formatExpiresIn(expiresAt),
    expired,
    intersectionPeriod: intersection,
    periodAligned: aligned,
    importScopeRelaxed: scopeRelaxed,
    attribution: buildAttributionCoverage(input.contacts, input.campaign),
    opportunitiesSummary: {
      total: insights.length,
      highPriority: insights.filter((row) => row.priority >= 70).length,
    },
  };

  const charts = buildOverviewCharts({
    google,
    fractal,
    campaignRows,
  });

  return {
    meta,
    overview: { googleAds: google, fractal },
    charts,
    journeyAnalytics: buildJourneyAnalytics(input.tracking),
    campaignRows,
    locationRows,
    funnel: buildFunnel(input.tracking, input.contacts),
    insights,
  };
}

export function reportSpendTotals(imports: StoredImport[]) {
  const parsed = imports.map((item) => item.parsed);
  const source = spendSourceImport(parsed);
  return source?.totals.spend ?? null;
}