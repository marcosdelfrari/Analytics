import type {
  GoogleAdsReportType,
  ParsedGoogleAdsImport,
  ParsedGoogleAdsRow,
} from "@/lib/campaign-analysis/types";

type ColumnMap = Partial<Record<
  | "campaign"
  | "keyword"
  | "matchType"
  | "status"
  | "adTitle"
  | "adGroup"
  | "finalUrl"
  | "searchTerm"
  | "location"
  | "spend"
  | "clicks"
  | "impressions"
  | "conversions"
  | "day",
  number
>>;

const CAMPAIGN_HEADERS = [
  "campanha",
  "campaign",
  "nome da campanha",
  "campaign name",
];

const KEYWORD_HEADERS = [
  "palavra-chave",
  "palavra-chave na rede de pesquisa do google",
  "keyword",
  "palavra chave",
];

const MATCH_HEADERS = [
  "tipo de correspondência",
  "tipo de correspondencia",
  "tipo de corresp.",
  "correspondência",
  "match type",
];

const AD_TITLE_HEADERS = [
  "título do anúncio",
  "titulo do anuncio",
  "título 1",
  "titulo 1",
  "anúncio",
  "ad",
  "headline",
];

const AD_GROUP_HEADERS = [
  "grupo de anúncios",
  "grupo de anuncios",
  "ad group",
];

const LOCATION_HEADERS = ["local", "location", "cidade", "city"];

const SEARCH_TERM_HEADERS = [
  "termo de pesquisa",
  "search term",
  "consulta de pesquisa",
];

const SPEND_HEADERS = ["custo", "cost", "gasto", "spend"];
const CLICK_HEADERS = ["cliques", "clicks"];
const IMPRESSION_HEADERS = ["impressões", "impressoes", "impressions", "impr."];
const CONVERSION_HEADERS = [
  "conversões",
  "conversoes",
  "conversions",
  "todas as conversões",
];
const DAY_HEADERS = ["dia", "day", "data"];

function normalizeHeader(value: string) {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function detectDelimiter(line: string) {
  const semicolons = (line.match(/;/g) ?? []).length;
  const commas = (line.match(/,/g) ?? []).length;
  return semicolons >= commas ? ";" : ",";
}

function parseCsvLine(line: string, delimiter: string) {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (char === delimiter && !inQuotes) {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function isHeaderCandidate(cells: string[]) {
  const map = buildColumnMap(cells);
  const matchedColumns = Object.values(map).filter(
    (index) => index !== undefined && index >= 0,
  ).length;
  return matchedColumns >= 2;
}

function parseCsv(text: string) {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const nonEmpty = lines.filter((line) => line.trim().length > 0);
  if (nonEmpty.length === 0) {
    return {
      preamble: [] as string[],
      headers: [] as string[],
      rows: [] as string[][],
    };
  }

  // Google Ads CSVs podem conter 1–3 linhas de título/período antes do cabeçalho real.
  let headerIndex = 0;
  let delimiter = detectDelimiter(nonEmpty[0] ?? "");
  const maxProbe = Math.min(nonEmpty.length, 6);
  for (let index = 0; index < maxProbe; index += 1) {
    const candidateDelimiter = detectDelimiter(nonEmpty[index] ?? "");
    const candidateCells = parseCsvLine(nonEmpty[index] ?? "", candidateDelimiter);
    if (isHeaderCandidate(candidateCells)) {
      headerIndex = index;
      delimiter = candidateDelimiter;
      break;
    }
  }

  const preamble = nonEmpty.slice(0, headerIndex);
  const headers = parseCsvLine(nonEmpty[headerIndex] ?? "", delimiter);
  const rows = nonEmpty
    .slice(headerIndex + 1)
    .map((line) => parseCsvLine(line, delimiter));
  return { preamble, headers, rows };
}

const MONTH_NAME_TO_NUMBER: Record<string, string> = {
  jan: "01",
  janeiro: "01",
  january: "01",
  fev: "02",
  fevereiro: "02",
  feb: "02",
  february: "02",
  mar: "03",
  marco: "03",
  march: "03",
  abr: "04",
  abril: "04",
  apr: "04",
  april: "04",
  mai: "05",
  maio: "05",
  may: "05",
  jun: "06",
  junho: "06",
  june: "06",
  jul: "07",
  julho: "07",
  july: "07",
  ago: "08",
  agosto: "08",
  aug: "08",
  august: "08",
  set: "09",
  setembro: "09",
  sep: "09",
  sept: "09",
  september: "09",
  out: "10",
  outubro: "10",
  oct: "10",
  october: "10",
  nov: "11",
  novembro: "11",
  november: "11",
  dez: "12",
  dezembro: "12",
  dec: "12",
  december: "12",
};

function parseHumanDate(raw: string): string | null {
  const cleaned = normalizeHeader(raw)
    .replace(/^["']+|["']+$/g, "")
    .replace(/\./g, "")
    .trim();
  if (!cleaned) return null;

  const direct = parseDateKeyBr(cleaned);
  if (direct) return direct;

  // PT-BR: "1 de nov de 2026" ou "01 de novembro de 2026"
  const ptMatch = /^(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})$/.exec(cleaned);
  if (ptMatch) {
    const month = MONTH_NAME_TO_NUMBER[ptMatch[2]!];
    if (month) {
      const day = ptMatch[1]!.padStart(2, "0");
      return `${ptMatch[3]}-${month}-${day}`;
    }
  }

  // EN: "nov 1, 2026" ou "november 1 2026"
  const enMatch = /^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(cleaned);
  if (enMatch) {
    const month = MONTH_NAME_TO_NUMBER[enMatch[1]!];
    if (month) {
      const day = enMatch[2]!.padStart(2, "0");
      return `${enMatch[3]}-${month}-${day}`;
    }
  }

  return null;
}

function parseDateRangeFromPreamble(
  preamble: string[],
): { from: string; to: string } | null {
  for (const rawLine of preamble) {
    const line = rawLine.replace(/^\uFEFF/, "").replace(/^["']+|["']+$/g, "").trim();
    if (!line) continue;

    // Remove prefixo opcional como "Período:" ou "Date range:"
    const withoutLabel = line.replace(/^[^:]{1,24}:\s*/i, "");
    const parts = withoutLabel.split(/\s+[-–—]\s+|\s+a\s+|\s+to\s+/i);
    if (parts.length !== 2) continue;

    const from = parseHumanDate(parts[0]!);
    const to = parseHumanDate(parts[1]!);
    if (from && to) {
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
  return null;
}

function indexFor(headers: string[], candidates: string[]) {
  const normalized = headers.map(normalizeHeader);
  for (const candidate of candidates) {
    const exact = normalized.findIndex((header) => header === candidate);
    if (exact >= 0) return exact;
  }
  for (const candidate of candidates) {
    const index = normalized.findIndex(
      (header) =>
        header.includes(candidate) &&
        !header.includes("/") &&
        !header.includes(" por "),
    );
    if (index >= 0) return index;
  }
  return -1;
}

function buildColumnMap(headers: string[]): ColumnMap {
  return {
    campaign: indexFor(headers, CAMPAIGN_HEADERS),
    keyword: indexFor(headers, KEYWORD_HEADERS),
    matchType: indexFor(headers, MATCH_HEADERS),
    status: indexFor(headers, [
      "status da palavra-chave",
      "status do anúncio",
      "status do anuncio",
      "status da campanha",
      "status",
      "estado",
    ]),
    adTitle: indexFor(headers, AD_TITLE_HEADERS),
    adGroup: indexFor(headers, AD_GROUP_HEADERS),
    finalUrl: indexFor(headers, ["url final", "final url", "página de destino"]),
    searchTerm: indexFor(headers, SEARCH_TERM_HEADERS),
    location: indexFor(headers, LOCATION_HEADERS),
    spend: indexFor(headers, SPEND_HEADERS),
    clicks: indexFor(headers, CLICK_HEADERS),
    impressions: indexFor(headers, IMPRESSION_HEADERS),
    conversions: indexFor(headers, CONVERSION_HEADERS),
    day: indexFor(headers, DAY_HEADERS),
  };
}

function detectReportType(map: ColumnMap): GoogleAdsReportType {
  if ((map.searchTerm ?? -1) >= 0) {
    return "search_term";
  }
  if ((map.keyword ?? -1) >= 0) {
    return "keyword";
  }
  if ((map.location ?? -1) >= 0 && (map.campaign ?? -1) < 0) {
    return "location";
  }
  if ((map.adTitle ?? -1) >= 0 || ((map.adGroup ?? -1) >= 0 && (map.campaign ?? -1) < 0)) {
    return "ad";
  }
  if ((map.campaign ?? -1) >= 0) {
    return "campaign";
  }
  return "unknown";
}

function cellAt(row: string[], index: number | undefined) {
  if (index === undefined || index < 0) return "";
  return row[index] ?? "";
}

function parseMoneyBr(value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "—" || trimmed === "-") return 0;
  const normalized = trimmed
    .replace(/[R$\s]/gi, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseIntBr(value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "—" || trimmed === "-") return 0;
  const normalized = trimmed.replace(/\./g, "").replace(",", ".");
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function parseDateKeyBr(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) return trimmed;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const brShort = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(trimmed);
  if (brShort) return `20${brShort[3]}-${brShort[2]}-${brShort[1]}`;
  return null;
}

function normalizeKeyword(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function isSummaryRow(row: string[]) {
  const first = normalizeHeader(row[0] ?? "");
  return (
    first.startsWith("total:") ||
    first === "total" ||
    first.startsWith("total geral")
  );
}

export function parseGoogleAdsCsv(
  fileName: string,
  raw: string,
  expectedType?: GoogleAdsReportType,
): ParsedGoogleAdsImport {
  const { preamble, headers, rows } = parseCsv(raw);
  const map = buildColumnMap(headers);
  const detected = detectReportType(map);
  const reportType =
    detected !== "unknown"
      ? detected === "campaign" && expectedType === "ad"
        ? "ad"
        : detected
      : expectedType ?? "unknown";

  const parsedRows: ParsedGoogleAdsRow[] = [];
  const campaignNames = new Set<string>();
  const dayKeys: string[] = [];

  for (const row of rows) {
    if (isSummaryRow(row)) continue;

    const spend = parseMoneyBr(cellAt(row, map.spend));
    const clicks = parseIntBr(cellAt(row, map.clicks));
    const impressions = parseIntBr(cellAt(row, map.impressions));
    const conversions = parseIntBr(cellAt(row, map.conversions));
    const campaign = cellAt(row, map.campaign);
    const keyword = cellAt(row, map.keyword);
    const searchTerm = cellAt(row, map.searchTerm);
    const location = cellAt(row, map.location);
    const adGroup = cellAt(row, map.adGroup);

    if (
      !campaign &&
      !keyword &&
      !searchTerm &&
      !location &&
      !cellAt(row, map.adTitle) &&
      spend === 0 &&
      clicks === 0
    ) {
      continue;
    }

    if (campaign) campaignNames.add(campaign.trim());

    const dayRaw = cellAt(row, map.day);
    const dayKey = parseDateKeyBr(dayRaw);
    if (dayKey) dayKeys.push(dayKey);

    parsedRows.push({
      campaign: campaign || undefined,
      keyword: keyword || undefined,
      matchType: cellAt(row, map.matchType) || undefined,
      status: cellAt(row, map.status) || undefined,
      adTitle: cellAt(row, map.adTitle) || undefined,
      adGroup: adGroup || undefined,
      finalUrl: cellAt(row, map.finalUrl) || undefined,
      searchTerm: searchTerm || undefined,
      location: location || undefined,
      spend,
      clicks,
      impressions,
      conversions,
    });
  }

  const totals = parsedRows.reduce(
    (acc, row) => ({
      spend: acc.spend + row.spend,
      clicks: acc.clicks + row.clicks,
      impressions: acc.impressions + row.impressions,
      conversions: acc.conversions + row.conversions,
    }),
    { spend: 0, clicks: 0, impressions: 0, conversions: 0 },
  );

  const sortedDays = [...new Set(dayKeys)].sort();
  const preambleRange =
    sortedDays.length === 0 ? parseDateRangeFromPreamble(preamble) : null;
  const periodFrom = sortedDays[0] ?? preambleRange?.from ?? null;
  const periodTo =
    sortedDays[sortedDays.length - 1] ?? preambleRange?.to ?? null;

  return {
    reportType,
    fileName,
    currency: "BRL",
    periodFrom,
    periodTo,
    campaignNames: [...campaignNames],
    rows: parsedRows,
    totals,
  };
}

export function keywordsFromImport(rows: ParsedGoogleAdsRow[]) {
  const byKeyword = new Map<string, ParsedGoogleAdsRow>();
  for (const row of rows) {
    const key = normalizeKeyword(row.keyword ?? row.searchTerm ?? "");
    if (!key) continue;
    const current = byKeyword.get(key);
    if (!current) {
      byKeyword.set(key, { ...row, keyword: row.keyword ?? row.searchTerm });
      continue;
    }
    byKeyword.set(key, {
      ...current,
      spend: current.spend + row.spend,
      clicks: current.clicks + row.clicks,
      impressions: current.impressions + row.impressions,
      conversions: current.conversions + row.conversions,
    });
  }
  return [...byKeyword.values()];
}

export { normalizeKeyword };