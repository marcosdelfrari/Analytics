import type {
  AttributionBreakdownRow,
  SiteTrackingAnalytics,
  UtmHighlightRow,
} from "@/lib/tracking-analytics-shared";

function aggregateUtmField(
  rows: AttributionBreakdownRow[],
  field: "campaign" | "term",
  emptyLabel: string,
  limit: number,
): UtmHighlightRow[] {
  const map = new Map<string, { pageviews: number; conversions: number }>();

  for (const row of rows) {
    const raw =
      field === "campaign" ? row.campaign : (row.term ?? "(sem termo)");
    if (!raw || raw === emptyLabel) continue;
    const current = map.get(raw) ?? { pageviews: 0, conversions: 0 };
    map.set(raw, {
      pageviews: current.pageviews + row.pageviews,
      conversions: current.conversions + (row.conversions ?? 0),
    });
  }

  return [...map.entries()]
    .map(([label, stats]) => ({ label, ...stats }))
    .sort(
      (a, b) =>
        b.conversions - a.conversions || b.pageviews - a.pageviews,
    )
    .slice(0, limit);
}

function attributionRowsForFallback(tracking: SiteTrackingAnalytics) {
  return [
    ...tracking.byAttribution,
    ...tracking.byPlatform.google.attribution,
    ...tracking.byPlatform.meta.attribution,
    ...tracking.byPlatform.other.attribution,
    ...tracking.byPlatform.none.attribution,
  ];
}

export function resolveTopUtmCampaigns(
  tracking: SiteTrackingAnalytics,
  limit = 5,
): UtmHighlightRow[] {
  if (tracking.topUtmCampaigns.length > 0) {
    return tracking.topUtmCampaigns.slice(0, limit);
  }
  return aggregateUtmField(
    tracking.byAttribution.length > 0
      ? tracking.byAttribution
      : attributionRowsForFallback(tracking),
    "campaign",
    "(sem campanha)",
    limit,
  );
}

export function resolveTopUtmTerms(
  tracking: SiteTrackingAnalytics,
  limit = 5,
): UtmHighlightRow[] {
  if (tracking.topUtmTerms.length > 0) {
    return tracking.topUtmTerms.slice(0, limit);
  }
  return aggregateUtmField(
    attributionRowsForFallback(tracking),
    "term",
    "(sem termo)",
    limit,
  );
}