import type {
  CampaignAnalysisView,
  CampaignInsight,
  CampaignTableRow,
} from "@/lib/campaign-analysis/types";
import { toCsv } from "@/lib/csv";
import { formatRangeLabel } from "@/lib/report-period";

function block(title: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  return `${title}\r\n${toCsv(headers, rows)}`;
}

function flattenCampaignRows(
  rows: CampaignTableRow[],
  depth = 0,
): Array<Array<string | number | null>> {
  const out: Array<Array<string | number | null>> = [];
  for (const row of rows) {
    out.push([
      `${"  ".repeat(depth)}${row.name}`,
      row.level,
      row.spend,
      row.clicks,
      row.impressions,
      row.ctr,
      row.adsConversions,
      row.trackedContacts,
      row.costPerContact,
    ]);
    if (row.children?.length) {
      out.push(...flattenCampaignRows(row.children, depth + 1));
    }
  }
  return out;
}

function insightRows(insights: CampaignInsight[]) {
  return insights.map((row) => [
    row.categoryLabel,
    row.title,
    row.evidence,
    row.explanation,
    row.suggestedAction,
    row.confidenceLabel,
    row.followUp,
  ]);
}

export function buildIntelligenceExportCsv(view: CampaignAnalysisView) {
  const intel = view.intelligence;
  const period =
    intel?.meta.intersectionPeriod ??
    view.reportWindow ??
    view.trackingWindow;
  const periodLabel = formatRangeLabel(period.from, period.to);

  const blocks: string[] = [];

  blocks.push(
    block(
      "=== Inteligência Fractal ===",
      ["Campo", "Valor"],
      [
        ["Campanha filtrada", view.campaign || "—"],
        ["Período analisado", periodLabel],
        [
          "Período Ads alinhado ao Fractal",
          intel?.meta.periodAligned ? "sim" : "não",
        ],
        ["Gerado em", new Date().toISOString()],
        ["Arquivos importados", view.imports.length],
      ],
    ),
  );

  if (view.imports.length > 0) {
    blocks.push(
      block(
        "=== Importações Google Ads ===",
        ["Arquivo", "Tipo", "Período", "Importado em"],
        view.imports.map((item) => [
          item.fileName,
          item.reportType,
          item.periodLabel,
          item.importedAt,
        ]),
      ),
    );
  }

  const g = intel?.overview.googleAds;
  const f = intel?.overview.fractal;
  if (g || f) {
    blocks.push(
      block(
        "=== Visão geral ===",
        ["Métrica", "Valor"],
        [
          ["Investimento (Ads)", g?.spend ?? null],
          ["Impressões (Ads)", g?.impressions ?? null],
          ["Cliques (Ads)", g?.clicks ?? null],
          ["CTR (Ads) %", g?.ctr ?? null],
          ["CPC (Ads)", g?.cpc ?? null],
          ["Conversões (Ads)", g?.adsConversions ?? null],
          ["Custo / conv. (Ads)", g?.costPerAdsConversion ?? null],
          ["Visitantes (Fractal)", f?.uniqueVisitors ?? null],
          ["Sessões (Fractal)", f?.sessions ?? null],
          ["Cliques WhatsApp (Fractal)", f?.whatsappClicks ?? null],
          ["Eventos formulário (Fractal)", f?.formEvents ?? null],
          ["Taxa clique WhatsApp %", f?.whatsappClickRate ?? null],
          ["Custo / clique WhatsApp", f?.costPerWhatsappClick ?? null],
        ],
      ),
    );
  }

  if (view.keywords.length > 0) {
    blocks.push(
      block(
        "=== Palavras-chave ===",
        [
          "Palavra-chave",
          "Tipo correspondência",
          "Investimento",
          "Impressões",
          "CTR %",
          "CPC",
          "Cliques",
          "Conv. Ads",
          "Custo / conv. Ads",
          "Cliques WA (site)",
          "Custo / ação site",
          "Vínculo Fractal",
        ],
        view.keywords.map((row) => [
          row.keyword,
          row.matchType,
          row.spend,
          row.impressions,
          row.ctr,
          row.cpc,
          row.adClicks,
          row.adsConversions,
          row.costPerAdsConversion,
          row.siteActions,
          row.costPerAction,
          row.situationLabel,
        ]),
      ),
    );
  }

  if (intel?.campaignRows.length) {
    blocks.push(
      block(
        "=== Campanhas e anúncios ===",
        [
          "Nome",
          "Nível",
          "Investimento",
          "Cliques",
          "Impressões",
          "CTR %",
          "Conv. Ads",
          "Cliques WA",
          "Custo / clique WA",
        ],
        flattenCampaignRows(intel.campaignRows),
      ),
    );
  }

  if (intel?.locationRows.length) {
    blocks.push(
      block(
        "=== Locais ===",
        ["Local", "Investimento", "Cliques", "Impressões", "CTR %", "Conv. Ads"],
        intel.locationRows.map((row) => [
          row.location,
          row.spend,
          row.clicks,
          row.impressions,
          row.ctr,
          row.adsConversions,
        ]),
      ),
    );
  }

  if (intel?.funnel.length) {
    blocks.push(
      block(
        "=== Funil ===",
        ["Etapa", "Volume", "Taxa etapa anterior %", "Abandono"],
        intel.funnel.map((step) => [
          step.label,
          step.count,
          step.rateFromPrevious,
          step.dropOff,
        ]),
      ),
    );
  }

  if (view.contacts.length > 0) {
    blocks.push(
      block(
        "=== Ações no site ===",
        [
          "Data",
          "Tipo",
          "Título",
          "Campanha UTM",
          "Termo UTM",
          "Página",
          "Visitante",
        ],
        view.contacts.map((row) => [
          row.at,
          row.kind,
          row.title,
          row.campaign,
          row.utmTermLabel,
          row.path,
          row.visitorId,
        ]),
      ),
    );
  }

  if (intel?.insights.length) {
    blocks.push(
      block(
        "=== Oportunidades ===",
        [
          "Categoria",
          "Título",
          "Evidência",
          "Explicação",
          "Ação sugerida",
          "Confiança",
          "Status",
        ],
        insightRows(intel.insights),
      ),
    );
  }

  return blocks.join("\r\n\r\n");
}

function slugFilePart(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)
    .toLowerCase();
}

export function intelligenceExportFilename(view: CampaignAnalysisView) {
  const date = new Date().toISOString().slice(0, 10);
  const campaign = slugFilePart(view.campaign || "campanhas");
  return `inteligencia-${campaign}-${date}.csv`;
}

export function downloadIntelligenceCsv(view: CampaignAnalysisView) {
  const body = buildIntelligenceExportCsv(view);
  const filename = intelligenceExportFilename(view);
  const blob = new Blob([body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function canExportIntelligence(view: CampaignAnalysisView) {
  if (view.demo) return false;
  if (view.imports.length > 0) return true;
  if (view.keywords.length > 0) return true;
  if (view.contacts.length > 0) return true;
  if ((view.intelligence?.locationRows.length ?? 0) > 0) return true;
  if ((view.intelligence?.insights.length ?? 0) > 0) return true;
  return false;
}