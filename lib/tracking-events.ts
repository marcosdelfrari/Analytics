/** Nome padrão do evento de conversão do site (fractal.track). */
export const SITE_CONVERSION_EVENT_NAME = "contato";

/** Nomes tratados como conversão na coleta e nos relatórios. */
const SITE_CONVERSION_EVENT_NAMES = new Set([
  SITE_CONVERSION_EVENT_NAME,
  "lead",
]);

/** Filtro SQL em `tracking.mov_hit` para hits de conversão do site. */
export function sqlHitIsSiteConversion() {
  const names = [...SITE_CONVERSION_EVENT_NAMES]
    .map((name) => `'${name.replace(/'/g, "''")}'`)
    .join(", ");
  return `(kind = 'event' AND LOWER(TRIM(name)) IN (${names}))`;
}

/** Chave estável do visitante em SQL (fallback no id do hit sem `visitor_id`). */
export function sqlHitConversionVisitorKey() {
  return `COALESCE(NULLIF(TRIM(visitor_id), ''), id::text)`;
}

/** Conversões do site = visitantes distintos que dispararam o evento no escopo. */
export function sqlCountDistinctSiteConversions() {
  return `COUNT(DISTINCT ${sqlHitConversionVisitorKey()}) FILTER (WHERE ${sqlHitIsSiteConversion()})`;
}

export function siteConversionVisitorKey(
  visitorId: string | null | undefined,
  hitId: string,
) {
  const trimmed = visitorId?.trim();
  return trimmed ? trimmed : hitId;
}

type ConversionVisitorHit = {
  id: string;
  name: string;
  kind: string;
  visitorId: string | null;
};

/** Conta visitantes únicos com conversão do site (período/lista já filtrados). */
export function countDistinctSiteConversionVisitors(
  hits: ConversionVisitorHit[],
) {
  const keys = new Set<string>();
  for (const hit of hits) {
    if (hit.kind === "pageview" || !isSiteConversionEvent(hit.name)) continue;
    keys.add(siteConversionVisitorKey(hit.visitorId, hit.id));
  }
  return keys.size;
}

/** Conta visitantes únicos em uma lista de hits de evento (ex.: histórico de um evento). */
export function countDistinctVisitorsForEventHits(
  hits: Array<{ id: string; visitorId: string | null }>,
) {
  const keys = new Set<string>();
  for (const hit of hits) {
    keys.add(siteConversionVisitorKey(hit.visitorId, hit.id));
  }
  return keys.size;
}

export function applyConversionVisitorCountsToEventRows(
  rows: { name: string; count: number }[],
  visitorsByEventName: Map<string, number>,
) {
  return rows.map((row) => {
    if (!isSiteConversionEvent(row.name)) return row;
    const visitors = visitorsByEventName.get(row.name.trim().toLowerCase());
    return visitors != null ? { ...row, count: visitors } : row;
  });
}

export function conversionRatePercent(
  pageviews: number,
  conversions: number,
) {
  return pageviews > 0 ? (conversions / pageviews) * 100 : 0;
}

export function totalConversionsFromEvents(
  rows: { name: string; count: number }[],
) {
  return rows
    .filter((row) => isSiteConversionEvent(row.name))
    .reduce((sum, row) => sum + row.count, 0);
}

export function isSiteConversionEvent(eventName: string | null | undefined) {
  if (!eventName) return false;
  return SITE_CONVERSION_EVENT_NAMES.has(eventName.trim().toLowerCase());
}

const POST_CONVERSION_PATH_KEYWORDS = [
  "obrigado",
  "obrigada",
  "thank-you",
  "thanks",
  "thankyou",
  "sucesso",
  "confirmacao",
  "confirmado",
  "confirmation",
  "success",
  "pedido-recebido",
  "compra-finalizada",
  "cadastro-realizado",
  "recebemos",
] as const;

export function normalizePagePath(path: string): string {
  const withoutQuery = path.split("?")[0]!.split("#")[0]!.trim() || "/";
  const lower = withoutQuery.toLowerCase();
  if (lower.length > 1 && lower.endsWith("/")) {
    return lower.slice(0, -1);
  }
  return lower || "/";
}

function pathMatchesSlugKeywords(
  path: string,
  keywords: readonly string[],
): boolean {
  const normalized = normalizePagePath(path);
  const segments = normalized.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";
  const slug = last.replace(/\.html?$/, "");

  return keywords.some((keyword) => {
    if (slug === keyword || normalized === `/${keyword}`) return true;
    return (
      slug.startsWith(`${keyword}-`) ||
      slug.startsWith(`${keyword}_`) ||
      slug.endsWith(`-${keyword}`) ||
      slug.endsWith(`_${keyword}`)
    );
  });
}

/** Página de agradecimento/confirmação — visitas esperadas, conversão ocorre na etapa anterior. */
export function isPostConversionPath(path: string): boolean {
  return pathMatchesSlugKeywords(path, POST_CONVERSION_PATH_KEYWORDS);
}

const INFORMATIONAL_PATH_KEYWORDS = [
  "legal",
  "politica",
  "politicas",
  "privacidade",
  "termos",
  "lgpd",
  "cookies",
  "cookie",
  "disclaimer",
  "privacy",
  "terms",
  "condicoes",
  "condicoes-de-uso",
] as const;

/** Páginas institucionais/políticas — não são landing de conversão. */
export function isInformationalPath(path: string): boolean {
  return pathMatchesSlugKeywords(path, INFORMATIONAL_PATH_KEYWORDS);
}

/** Excluir de insights de CTA, vazamento e escala de landing. */
export function shouldExcludeFromLandingInsights(path: string): boolean {
  return isPostConversionPath(path) || isInformationalPath(path);
}

export function siteConversionTrackSnippet(
  eventName: string = SITE_CONVERSION_EVENT_NAME,
) {
  return `fractal.track("${eventName}", { botao: "whatsapp" });`;
}

export function siteConversionTrackExampleSnippet(
  eventName: string = SITE_CONVERSION_EVENT_NAME,
) {
  return `fractal.track("${eventName}", { origem: "formulario" });`;
}
