/** Normaliza nomes de campanha para comparação entre Google Ads e UTMs. */
export function normalizeCampaignKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[|/_-]+/g, " ")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function significantTokens(key: string) {
  const stop = new Set(["pesq", "search", "google", "ads", "lead", "leads"]);
  return key
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length > 2 && !stop.has(token));
}

/**
 * Relaciona campanha do Ads com utm_campaign do Fractal sem exigir texto idêntico.
 */
export function campaignsMatch(
  googleAdsCampaign: string,
  utmCampaign: string,
): boolean {
  const a = normalizeCampaignKey(googleAdsCampaign);
  const b = normalizeCampaignKey(utmCampaign);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;

  const tokensA = significantTokens(a);
  const tokensB = significantTokens(b);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  let overlap = 0;
  for (const token of tokensA) {
    if (tokensB.some((other) => other === token || other.includes(token) || token.includes(other))) {
      overlap += 1;
    }
  }

  if (overlap >= 2) return true;
  if (overlap === 1 && tokensA.length === 1 && tokensB.length === 1) return true;
  return false;
}

export function filterAttributionByCampaign<
  T extends { campaign: string },
>(rows: T[], selectedCampaign: string): T[] {
  const needle = selectedCampaign.trim();
  if (!needle) return rows;
  return rows.filter((row) => campaignsMatch(needle, row.campaign));
}