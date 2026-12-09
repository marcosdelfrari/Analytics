import type {
  GoogleAdsReportType,
  ParsedGoogleAdsImport,
} from "@/lib/campaign-analysis/types";

const STORAGE_PREFIX = "fractal_campaign_csv_v1";

export type LocalCsvSlot = "ad" | "keyword";

export type LocalCampaignImportRecord = {
  id: string;
  slot: LocalCsvSlot;
  fileName: string;
  campaignName: string;
  parsed: ParsedGoogleAdsImport;
  savedAt: string;
};

function storageKey(companyId: string) {
  return `${STORAGE_PREFIX}:${companyId}`;
}

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function readLocalCampaignImports(
  companyId: string,
): LocalCampaignImportRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(companyId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalCampaignImportRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCampaignImports(
  companyId: string,
  records: LocalCampaignImportRecord[],
) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey(companyId), JSON.stringify(records));
}

export function saveLocalCampaignImport(input: {
  companyId: string;
  slot: LocalCsvSlot;
  fileName: string;
  parsed: ParsedGoogleAdsImport;
  campaignHint?: string;
}) {
  const campaignName =
    input.campaignHint?.trim() ||
    input.parsed.campaignNames[0]?.trim() ||
    "";
  const next: LocalCampaignImportRecord = {
    id: newId(),
    slot: input.slot,
    fileName: input.fileName,
    campaignName,
    parsed: input.parsed,
    savedAt: new Date().toISOString(),
  };
  const kept = readLocalCampaignImports(input.companyId).filter(
    (item) => item.slot !== input.slot,
  );
  writeLocalCampaignImports(input.companyId, [...kept, next]);
  return next;
}

export function clearLocalCampaignImports(companyId: string) {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(storageKey(companyId));
}

/** @deprecated Use `readCampaignImports` + `importsForBuild` (IndexedDB). */
export function localImportsForBuild(companyId: string) {
  return readLocalCampaignImports(companyId).map((item) => ({
    id: item.id,
    fileName: item.fileName,
    reportType: item.parsed.reportType as GoogleAdsReportType,
    periodFrom: item.parsed.periodFrom,
    periodTo: item.parsed.periodTo,
    campaignName: item.campaignName,
    parsed: item.parsed,
    createdAt: new Date(item.savedAt),
  }));
}