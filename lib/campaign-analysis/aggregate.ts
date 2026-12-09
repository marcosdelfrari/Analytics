import { campaignsMatch } from "@/lib/campaign-analysis/campaign-match";
import { aggregateGoogleAdsRows } from "@/lib/campaign-analysis/import-metrics";
import { normalizeKeyword } from "@/lib/campaign-analysis/parse-google-ads-csv";
import type {
  CampaignTableRow,
  IntelligenceOverviewMetrics,
  LocationTableRow,
  ParsedGoogleAdsImport,
} from "@/lib/campaign-analysis/types";
import type { SiteTrackingAnalytics } from "@/lib/tracking-analytics-shared";
import type { TrackingWindow } from "@/lib/report-period";

function safeRate(numerator: number, denominator: number) {
  if (denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

function safeDivide(numerator: number, denominator: number) {
  if (denominator <= 0) return null;
  return numerator / denominator;
}

function filterRowsByCampaign(
  rows: ParsedGoogleAdsImport["rows"],
  campaign: string,
) {
  if (!campaign.trim()) return rows;
  return rows.filter((row) => {
    if (!row.campaign) return true;
    return campaignsMatch(campaign, row.campaign);
  });
}

/** Fonte de verdade para investimento no nível campanha: relatório de campanha. */
export function spendSourceImport(imports: ParsedGoogleAdsImport[]) {
  return (
    imports.find((item) => item.reportType === "campaign") ??
    imports.find((item) => item.reportType === "ad") ??
    null
  );
}

export function keywordSourceImport(imports: ParsedGoogleAdsImport[]) {
  return imports.find((item) => item.reportType === "keyword") ?? null;
}

export function locationSourceImport(imports: ParsedGoogleAdsImport[]) {
  return imports.find((item) => item.reportType === "location") ?? null;
}

export function adSourceImport(imports: ParsedGoogleAdsImport[]) {
  return imports.find((item) => item.reportType === "ad") ?? null;
}

export function intersectionWindow(
  report: TrackingWindow | null,
  tracking: TrackingWindow,
): TrackingWindow | null {
  if (!report) return null;
  const from = report.from > tracking.from ? report.from : tracking.from;
  const to = report.to < tracking.to ? report.to : tracking.to;
  if (from > to) return null;
  return { from, to };
}

export function googleOverviewFromImports(
  imports: ParsedGoogleAdsImport[],
  campaign: string,
): IntelligenceOverviewMetrics["googleAds"] {
  const source = spendSourceImport(imports);
  if (!source) {
    return {
      spend: null,
      impressions: null,
      clicks: null,
      ctr: null,
      cpc: null,
      adsConversions: null,
      costPerAdsConversion: null,
    };
  }

  const metrics = aggregateGoogleAdsRows(source, campaign);

  return {
    spend: metrics.spend,
    impressions: metrics.impressions,
    clicks: metrics.clicks,
    ctr: safeRate(metrics.clicks, metrics.impressions),
    cpc: safeDivide(metrics.spend, metrics.clicks),
    adsConversions: metrics.adsConversions,
    costPerAdsConversion: safeDivide(metrics.spend, metrics.adsConversions),
  };
}

export function fractalOverview(
  tracking: SiteTrackingAnalytics | null,
  campaign: string,
  spend: number | null,
  periodAligned: boolean,
  siteActions: { whatsapp: number; form: number },
): IntelligenceOverviewMetrics["fractal"] {
  if (!tracking?.ready) {
    return {
      uniqueVisitors: null,
      sessions: null,
      whatsappClicks: null,
      formEvents: null,
      whatsappClickRate: null,
      costPerWhatsappClick: null,
    };
  }

  const googleRows = tracking.byPlatform.google.attribution.filter((row) =>
    campaign.trim() ? campaignsMatch(campaign, row.campaign) : true,
  );

  const uniqueVisitors =
    googleRows.length > 0
      ? googleRows.reduce((sum, row) => sum + row.pageviews, 0)
      : tracking.totals.visitors;

  const sessions = googleRows.reduce((sum, row) => sum + row.pageviews, 0);

  const whatsappFromEvents = tracking.eventsByName
    .filter((row) => /whatsapp/i.test(row.name))
    .reduce((sum, row) => sum + row.count, 0);

  const whatsappClicks = siteActions.whatsapp || whatsappFromEvents || 0;
  const formEvents = siteActions.form;

  const whatsappClickRate = safeRate(whatsappClicks, sessions);
  const costPerWhatsappClick =
    periodAligned && spend !== null && whatsappClicks > 0
      ? spend / whatsappClicks
      : null;

  return {
    uniqueVisitors,
    sessions,
    whatsappClicks: whatsappClicks > 0 ? whatsappClicks : null,
    formEvents: formEvents > 0 ? formEvents : null,
    whatsappClickRate,
    costPerWhatsappClick,
  };
}

export function buildLocationRows(
  imports: ParsedGoogleAdsImport[],
): LocationTableRow[] {
  const source = locationSourceImport(imports);
  if (!source) return [];

  const byLocation = new Map<string, LocationTableRow>();
  for (const row of source.rows) {
    const key = (row.location ?? "").trim();
    if (!key) continue;
    const current = byLocation.get(key) ?? {
      location: key,
      spend: 0,
      clicks: 0,
      impressions: 0,
      ctr: null,
      adsConversions: 0,
      costPerAdsConversion: null,
    };
    current.spend += row.spend;
    current.clicks += row.clicks;
    current.impressions += row.impressions;
    current.adsConversions += row.conversions;
    byLocation.set(key, current);
  }

  return [...byLocation.values()]
    .map((row) => ({
      ...row,
      ctr: safeRate(row.clicks, row.impressions),
      costPerAdsConversion: safeDivide(row.spend, row.adsConversions),
    }))
    .sort((a, b) => b.spend - a.spend);
}

export function buildCampaignHierarchy(
  imports: ParsedGoogleAdsImport[],
  campaign: string,
  tracking: SiteTrackingAnalytics | null,
  periodAligned: boolean,
  siteActions: { whatsapp: number; form: number } = { whatsapp: 0, form: 0 },
): CampaignTableRow[] {
  const campaignImport = imports.find((item) => item.reportType === "campaign");
  const adImport = adSourceImport(imports);
  const spendImport = campaignImport ?? adImport;
  if (!spendImport) return [];

  const campaignRows = spendImport.rows.filter((row) => {
    if (!row.campaign) return true;
    return !campaign.trim() || campaignsMatch(campaign, row.campaign);
  });

  const campaignNodes: CampaignTableRow[] = [];

  for (const row of campaignRows.length > 0 ? campaignRows : [null]) {
    const name =
      row?.campaign ??
      campaignImport?.campaignNames[0] ??
      campaign ??
      "Campanha";
    const spend = row?.spend ?? spendImport.totals.spend;
    const clicks = row?.clicks ?? spendImport.totals.clicks;
    const impressions = row?.impressions ?? spendImport.totals.impressions;
    const adsConversions =
      row?.conversions ?? spendImport.totals.conversions;

    const tracked = fractalOverview(
      tracking,
      name,
      spend,
      periodAligned,
      siteActions,
    );

    const children = buildAdGroupChildren(
      adImport,
      name,
      tracking,
      periodAligned,
      siteActions,
    );

    campaignNodes.push({
      id: `campaign:${normalizeKeyword(name)}`,
      level: "campaign",
      name,
      status: row?.status,
      spend,
      impressions,
      clicks,
      ctr: safeRate(clicks, impressions),
      cpc: safeDivide(spend, clicks),
      adsConversions,
      costPerAdsConversion: safeDivide(spend, adsConversions),
      trackedVisitors: tracked.uniqueVisitors,
      trackedContacts: tracked.whatsappClicks,
      contactRate: tracked.whatsappClickRate,
      costPerContact: tracked.costPerWhatsappClick,
      children: children.length > 0 ? children : undefined,
    });
  }

  return campaignNodes;
}

function buildAdGroupChildren(
  adImport: ParsedGoogleAdsImport | null,
  campaignName: string,
  tracking: SiteTrackingAnalytics | null,
  periodAligned: boolean,
  siteActions: { whatsapp: number; form: number },
): CampaignTableRow[] {
  if (!adImport) return [];
  const byGroup = new Map<string, CampaignTableRow>();

  for (const row of adImport.rows) {
    const group = row.adGroup?.trim() || "Sem grupo";
    const current = byGroup.get(group) ?? {
      id: `adgroup:${normalizeKeyword(group)}`,
      level: "ad_group" as const,
      name: group,
      spend: 0,
      impressions: 0,
      clicks: 0,
      ctr: null,
      cpc: null,
      adsConversions: 0,
      costPerAdsConversion: null,
      trackedVisitors: null,
      trackedContacts: null,
      contactRate: null,
      costPerContact: null,
      children: [] as CampaignTableRow[],
    };
    current.spend += row.spend;
    current.clicks += row.clicks;
    current.impressions += row.impressions;
    current.adsConversions += row.conversions;

    if (row.adTitle) {
      current.children!.push({
        id: `ad:${normalizeKeyword(row.adTitle)}:${row.finalUrl ?? ""}`,
        level: "ad",
        name: row.adTitle,
        status: row.status,
        spend: row.spend,
        impressions: row.impressions,
        clicks: row.clicks,
        ctr: safeRate(row.clicks, row.impressions),
        cpc: safeDivide(row.spend, row.clicks),
        adsConversions: row.conversions,
        costPerAdsConversion: safeDivide(row.spend, row.conversions),
        trackedVisitors: null,
        trackedContacts: null,
        contactRate: null,
        costPerContact: null,
      });
    }

    byGroup.set(group, current);
  }

  const tracked = fractalOverview(
    tracking,
    campaignName,
    null,
    periodAligned,
    siteActions,
  );

  return [...byGroup.values()]
    .map((group) => ({
      ...group,
      ctr: safeRate(group.clicks, group.impressions),
      cpc: safeDivide(group.spend, group.clicks),
      costPerAdsConversion: safeDivide(group.spend, group.adsConversions),
      trackedVisitors: tracked.uniqueVisitors,
      trackedContacts: tracked.whatsappClicks,
      contactRate: tracked.whatsappClickRate,
      costPerContact: tracked.costPerWhatsappClick,
      children:
        group.children && group.children.length > 0 ? group.children : undefined,
    }))
    .sort((a, b) => b.spend - a.spend);
}