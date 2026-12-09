import type {
  GoogleAdsReportType,
  ImportValidationRow,
  ParsedGoogleAdsImport,
} from "@/lib/campaign-analysis/types";
import { formatRangeLabel } from "@/lib/report-period";
import { buildImportDedupeKey } from "@/lib/campaign-analysis/import-storage";

const REPORT_LABEL: Record<GoogleAdsReportType, string> = {
  campaign: "Campanha",
  keyword: "Palavras-chave",
  ad: "Anúncios",
  location: "Locais",
  search_term: "Termos de pesquisa",
  unknown: "Não identificado",
};

function periodLabel(parsed: ParsedGoogleAdsImport) {
  if (parsed.periodFrom && parsed.periodTo) {
    return formatRangeLabel(parsed.periodFrom, parsed.periodTo);
  }
  return "Período não identificado";
}

function periodsOverlap(
  a: { from: string | null; to: string | null },
  b: { from: string | null; to: string | null },
) {
  if (!a.from || !a.to || !b.from || !b.to) return true;
  return a.from <= b.to && b.from <= a.to;
}

export function validateImportBatch(input: {
  companyId: string;
  items: Array<{ fileName: string; parsed: ParsedGoogleAdsImport }>;
  existing: Array<{
    reportType: GoogleAdsReportType;
    periodFrom: string | null;
    periodTo: string | null;
    campaignName: string;
  }>;
}): ImportValidationRow[] {
  const rows: ImportValidationRow[] = [];
  const batchPeriods: Array<{ from: string | null; to: string | null }> = [];

  for (const item of input.items) {
    const messages: string[] = [];
    let status: ImportValidationRow["status"] = "ok";
    const { parsed } = item;

    if (parsed.reportType === "unknown") {
      status = "error";
      messages.push("Colunas não reconhecidas. Verifique se exportou do Google Ads.");
    }

    if (parsed.rows.length === 0) {
      status = status === "error" ? "error" : "warning";
      messages.push("Nenhum registro útil após ignorar totais e linhas vazias.");
    }

    const pl = periodLabel(parsed);
    if (pl === "Período não identificado") {
      status = status === "error" ? "error" : "warning";
      messages.push(
        "Período não encontrado no arquivo. Confira se a linha de datas está presente.",
      );
    } else {
      batchPeriods.push({ from: parsed.periodFrom, to: parsed.periodTo });
    }

    for (const other of batchPeriods.slice(0, -1)) {
      if (!periodsOverlap(other, { from: parsed.periodFrom, to: parsed.periodTo })) {
        status = status === "ok" ? "warning" : status;
        messages.push(
          "Período deste arquivo não coincide com outro arquivo do mesmo lote.",
        );
      }
    }

    const campaignHint = parsed.campaignNames[0]?.trim() ?? "";
    const dedupeKey = buildImportDedupeKey({
      companyId: input.companyId,
      reportType: parsed.reportType,
      periodFrom: parsed.periodFrom,
      periodTo: parsed.periodTo,
      campaignName: campaignHint,
    });

    const duplicate = input.existing.find(
      (row) =>
        buildImportDedupeKey({
          companyId: input.companyId,
          reportType: row.reportType,
          periodFrom: row.periodFrom,
          periodTo: row.periodTo,
          campaignName: row.campaignName,
        }) === dedupeKey,
    );
    if (duplicate) {
      messages.push("Substituirá importação anterior do mesmo tipo e período.");
    }

    rows.push({
      id: `${item.fileName}-${parsed.reportType}`,
      fileName: item.fileName,
      reportType: parsed.reportType,
      reportTypeLabel: REPORT_LABEL[parsed.reportType],
      periodLabel: pl,
      accountHint: campaignHint || "Conta não identificada no CSV",
      rowCount: parsed.rows.length,
      status,
      messages,
    });
  }

  return rows;
}

export function batchHasBlockingErrors(rows: ImportValidationRow[]) {
  return rows.some((row) => row.status === "error");
}