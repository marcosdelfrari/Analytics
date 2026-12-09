import { campaignsMatch } from "@/lib/campaign-analysis/campaign-match";
import type { ParsedGoogleAdsImport } from "@/lib/campaign-analysis/types";

/** Agrega métricas do CSV quando o filtro de campanha não encontra linhas (export single-campaign). */
export function aggregateGoogleAdsRows(
  source: ParsedGoogleAdsImport,
  selectedCampaign: string,
) {
  const filtered = source.rows.filter((row) =>
    row.campaign
      ? campaignsMatch(selectedCampaign, row.campaign)
      : true,
  );

  const fromRows = (rows: ParsedGoogleAdsImport["rows"]) => ({
    spend: rows.reduce((sum, row) => sum + row.spend, 0),
    clicks: rows.reduce((sum, row) => sum + row.clicks, 0),
    impressions: rows.reduce((sum, row) => sum + row.impressions, 0),
    adsConversions: rows.reduce((sum, row) => sum + row.conversions, 0),
  });

  let metrics = fromRows(filtered);
  let scopeRelaxed = false;

  const empty =
    metrics.spend === 0 &&
    metrics.clicks === 0 &&
    metrics.impressions === 0;

  if (empty && (source.totals.spend > 0 || source.totals.clicks > 0)) {
    metrics = {
      spend: source.totals.spend,
      clicks: source.totals.clicks,
      impressions: source.totals.impressions,
      adsConversions: source.totals.conversions,
    };
    scopeRelaxed = Boolean(selectedCampaign.trim());
  }

  if (
    empty &&
    metrics.spend === 0 &&
    metrics.clicks === 0 &&
    source.rows.length > 0
  ) {
    metrics = fromRows(source.rows);
    scopeRelaxed = true;
  }

  return { ...metrics, scopeRelaxed };
}