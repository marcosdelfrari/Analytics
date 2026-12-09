import type {
  GoogleAdsReportType,
  ParsedGoogleAdsImport,
} from "@/lib/campaign-analysis/types";

const DB_NAME = "fractal_campaign_intel_v1";
const DB_VERSION = 1;
const STORE_IMPORTS = "imports";
const STORE_META = "meta";
const TTL_MS = 24 * 60 * 60 * 1000;

export type CampaignImportRecord = {
  id: string;
  companyId: string;
  dedupeKey: string;
  fileName: string;
  reportType: GoogleAdsReportType;
  campaignName: string;
  periodFrom: string | null;
  periodTo: string | null;
  parsed: ParsedGoogleAdsImport;
  importedAt: string;
  expiresAt: string;
};

export type InsightFollowUpState = Record<
  string,
  "pending" | "testing" | "applied" | "dismissed"
>;

type MetaRecord = {
  companyId: string;
  insightFollowUps: InsightFollowUpState;
  updatedAt: string;
};

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `import-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function isExpired(iso: string, now = Date.now()) {
  return Date.parse(iso) <= now;
}

export function buildImportDedupeKey(input: {
  companyId: string;
  reportType: GoogleAdsReportType;
  periodFrom: string | null;
  periodTo: string | null;
  campaignName: string;
}) {
  return [
    input.companyId,
    input.reportType,
    input.periodFrom ?? "_",
    input.periodTo ?? "_",
    input.campaignName.trim().toLowerCase() || "_",
  ].join("|");
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB indisponível neste navegador."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_IMPORTS)) {
        const store = db.createObjectStore(STORE_IMPORTS, { keyPath: "id" });
        store.createIndex("companyId", "companyId", { unique: false });
        store.createIndex("dedupeKey", "dedupeKey", { unique: true });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "companyId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Falha ao abrir IndexedDB"));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, metaStore: IDBObjectStore) => Promise<T>,
) {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction([STORE_IMPORTS, STORE_META], mode);
    const store = tx.objectStore(STORE_IMPORTS);
    const metaStore = tx.objectStore(STORE_META);
    run(store, metaStore)
      .then(resolve)
      .catch(reject);
    tx.oncomplete = () => db.close();
    tx.onerror = () => reject(tx.error ?? new Error("Transação IndexedDB falhou"));
  });
}

async function listAllImports(store: IDBObjectStore): Promise<CampaignImportRecord[]> {
  return new Promise((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () =>
      resolve((request.result as CampaignImportRecord[]) ?? []);
    request.onerror = () => reject(request.error);
  });
}

async function purgeExpiredForCompany(
  store: IDBObjectStore,
  companyId: string,
  now = Date.now(),
) {
  const all = await listAllImports(store);
  const toDelete = all.filter(
    (row) => row.companyId === companyId && isExpired(row.expiresAt, now),
  );
  for (const row of toDelete) {
    store.delete(row.id);
  }
}

export async function purgeExpiredImports(companyId: string) {
  try {
    await withStore("readwrite", async (store) => {
      await purgeExpiredForCompany(store, companyId);
    });
  } catch {
    // Falha silenciosa — UI deve indicar estado
  }
}

export async function readCampaignImports(
  companyId: string,
): Promise<CampaignImportRecord[]> {
  await purgeExpiredImports(companyId);
  return withStore("readonly", async (store) => {
    const all = await listAllImports(store);
    const now = Date.now();
    return all
      .filter(
        (row) => row.companyId === companyId && !isExpired(row.expiresAt, now),
      )
      .sort((a, b) => b.importedAt.localeCompare(a.importedAt));
  });
}

export async function upsertCampaignImports(input: {
  companyId: string;
  items: Array<{
    fileName: string;
    parsed: ParsedGoogleAdsImport;
    campaignHint?: string;
  }>;
}) {
  const importedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + TTL_MS).toISOString();

  return withStore("readwrite", async (store) => {
    await purgeExpiredForCompany(store, input.companyId);
    const existing = (await listAllImports(store)).filter(
      (row) => row.companyId === input.companyId && !isExpired(row.expiresAt),
    );

    const saved: CampaignImportRecord[] = [];

    for (const item of input.items) {
      const campaignName =
        item.campaignHint?.trim() ||
        item.parsed.campaignNames[0]?.trim() ||
        "";
      const dedupeKey = buildImportDedupeKey({
        companyId: input.companyId,
        reportType: item.parsed.reportType,
        periodFrom: item.parsed.periodFrom,
        periodTo: item.parsed.periodTo,
        campaignName,
      });

      const previous = existing.find((row) => row.dedupeKey === dedupeKey);
      const record: CampaignImportRecord = {
        id: previous?.id ?? newId(),
        companyId: input.companyId,
        dedupeKey,
        fileName: item.fileName,
        reportType: item.parsed.reportType,
        campaignName,
        periodFrom: item.parsed.periodFrom,
        periodTo: item.parsed.periodTo,
        parsed: item.parsed,
        importedAt,
        expiresAt,
      };

      store.put(record);
      saved.push(record);

      const index = existing.findIndex((row) => row.dedupeKey === dedupeKey);
      if (index >= 0) existing[index] = record;
      else existing.push(record);
    }

    return saved;
  });
}

export async function clearCampaignImports(companyId: string) {
  await withStore("readwrite", async (store, metaStore) => {
    const all = await listAllImports(store);
    for (const row of all) {
      if (row.companyId === companyId) store.delete(row.id);
    }
    metaStore.put({
      companyId,
      insightFollowUps: {},
      updatedAt: new Date().toISOString(),
    } satisfies MetaRecord);
  });
}

export async function readInsightFollowUps(
  companyId: string,
): Promise<InsightFollowUpState> {
  try {
    return await withStore("readonly", async (_store, metaStore) => {
      return new Promise<InsightFollowUpState>((resolve, reject) => {
        const req = metaStore.get(companyId);
        req.onsuccess = () => {
          const row = req.result as MetaRecord | undefined;
          resolve(row?.insightFollowUps ?? {});
        };
        req.onerror = () => reject(req.error);
      });
    });
  } catch {
    return {};
  }
}

export async function saveInsightFollowUp(input: {
  companyId: string;
  insightId: string;
  followUp: InsightFollowUpState[string];
}) {
  await withStore("readwrite", async (_store, metaStore) => {
    const current = await new Promise<MetaRecord | undefined>((resolve, reject) => {
      const req = metaStore.get(input.companyId);
      req.onsuccess = () => resolve(req.result as MetaRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    const next: MetaRecord = {
      companyId: input.companyId,
      insightFollowUps: {
        ...(current?.insightFollowUps ?? {}),
        [input.insightId]: input.followUp,
      },
      updatedAt: new Date().toISOString(),
    };
    metaStore.put(next);
  });
}

export function importsForBuild(records: CampaignImportRecord[]) {
  return records.map((item) => ({
    id: item.id,
    fileName: item.fileName,
    reportType: item.reportType,
    periodFrom: item.periodFrom,
    periodTo: item.periodTo,
    campaignName: item.campaignName,
    parsed: item.parsed,
    createdAt: new Date(item.importedAt),
    expiresAt: item.expiresAt,
  }));
}

export function formatExpiresIn(expiresAt: string | null, now = Date.now()) {
  if (!expiresAt) return null;
  const diff = Date.parse(expiresAt) - now;
  if (diff <= 0) return "Expirado";
  const hours = Math.floor(diff / (60 * 60 * 1000));
  const minutes = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
  if (hours > 0) return `${hours}h ${minutes}min restantes`;
  return `${minutes}min restantes`;
}

export const IMPORT_TTL_MS = TTL_MS;

/** Migra registros antigos do localStorage para IndexedDB (uma vez). */
export async function migrateLegacyLocalStorage(companyId: string) {
  if (typeof window === "undefined") return;
  const legacyKey = `fractal_campaign_csv_v1:${companyId}`;
  const raw = window.localStorage.getItem(legacyKey);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as Array<{
      fileName: string;
      parsed: ParsedGoogleAdsImport;
      campaignName?: string;
    }>;
    if (!Array.isArray(parsed) || parsed.length === 0) return;
    await upsertCampaignImports({
      companyId,
      items: parsed.map((item) => ({
        fileName: item.fileName,
        parsed: item.parsed,
        campaignHint: item.campaignName,
      })),
    });
    window.localStorage.removeItem(legacyKey);
  } catch {
    // Ignora migração inválida
  }
}