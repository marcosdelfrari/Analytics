import { formatNumber, formatPercent } from "@/lib/format";
import { resolveTopUtmCampaigns } from "@/lib/fractal-utm-highlights";
import { trackingTotalsForFilter } from "@/lib/tracking-filter-totals";
import type { SiteTrackingAnalytics } from "@/lib/tracking-analytics-shared";
import {
  conversionRatePercent,
  shouldExcludeFromLandingInsights,
} from "@/lib/tracking-events";
import type { TrackingMediaOrigin } from "@/lib/utm-platform";

export type FractalValueHighlightCard = {
  id: "campaign" | "channel" | "page";
  eyebrow: string;
  title: string;
  metric: string;
  detail?: string;
};

const ORIGIN_LABEL: Record<TrackingMediaOrigin, string> = {
  google: "Google Ads",
  meta: "Meta Ads",
  other: "Outras origens",
  none: "Sem UTM",
};

function resolveBestChannel(
  tracking: SiteTrackingAnalytics,
): FractalValueHighlightCard | null {
  const candidates = (["google", "meta", "other"] as TrackingMediaOrigin[])
    .map((origin) => ({
      origin,
      label: ORIGIN_LABEL[origin],
      ...trackingTotalsForFilter(tracking, origin),
    }))
    .filter((item) => item.pageviews > 0);

  if (candidates.length === 0) return null;

  const withConversions = candidates.filter((item) => item.conversions > 0);
  const pool = withConversions.length > 0 ? withConversions : candidates;

  const best = [...pool].sort(
    (a, b) =>
      b.conversionRate - a.conversionRate ||
      b.conversions - a.conversions ||
      b.pageviews - a.pageviews,
  )[0];

  if (!best) return null;

  return {
    id: "channel",
    eyebrow: "Melhor canal",
    title: best.label,
    metric: `${formatNumber(best.conversions)} conv. · ${formatPercent(best.conversionRate)} taxa`,
    detail: `${formatNumber(best.pageviews)} visitas no período`,
  };
}

function resolveBestPage(
  tracking: SiteTrackingAnalytics,
): FractalValueHighlightCard | null {
  const rows = tracking.byPath
    .filter((row) => !shouldExcludeFromLandingInsights(row.path))
    .map((row) => ({
      path: row.path,
      pageviews: row.pageviews,
      conversions: row.conversions ?? 0,
      rate: conversionRatePercent(row.pageviews, row.conversions ?? 0),
    }))
    .filter((row) => row.pageviews > 0);

  if (rows.length === 0) return null;

  const best = [...rows].sort(
    (a, b) =>
      b.conversions - a.conversions ||
      b.rate - a.rate ||
      b.pageviews - a.pageviews,
  )[0];

  return {
    id: "page",
    eyebrow: "Melhor página",
    title: best.path,
    metric: `${formatNumber(best.conversions)} conv. · ${formatPercent(best.rate)} taxa`,
    detail: `${formatNumber(best.pageviews)} visitas`,
  };
}

function resolveBestCampaign(
  tracking: SiteTrackingAnalytics,
): FractalValueHighlightCard | null {
  const top = resolveTopUtmCampaigns(tracking, 1)[0];
  if (!top) return null;

  const rate = conversionRatePercent(top.pageviews, top.conversions);

  return {
    id: "campaign",
    eyebrow: "Melhor campanha",
    title: top.label,
    metric: `${formatNumber(top.conversions)} conv. · ${formatPercent(rate)} taxa`,
    detail: `${formatNumber(top.pageviews)} visitas · UTM`,
  };
}

/** Cartões de maior valor do período (campanha, canal e página). */
export function buildFractalValueHighlights(
  tracking: SiteTrackingAnalytics | null,
): FractalValueHighlightCard[] {
  if (!tracking?.ready) return [];

  return [
    resolveBestCampaign(tracking),
    resolveBestChannel(tracking),
    resolveBestPage(tracking),
  ].filter((card): card is FractalValueHighlightCard => card !== null);
}