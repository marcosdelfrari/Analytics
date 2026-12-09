import { keywordsFromImport } from "@/lib/campaign-analysis/parse-google-ads-csv";
import type {
  CampaignInsight,
  CampaignTableRow,
  KeywordAnalysisRow,
} from "@/lib/campaign-analysis/types";
import { formatCurrencyDetailed, formatNumber, formatPercent } from "@/lib/format";
import type { InsightFollowUpState } from "@/lib/campaign-analysis/import-storage";

function categoryLabel(category: CampaignInsight["category"]) {
  switch (category) {
    case "opportunity":
      return "Oportunidade";
    case "attention":
      return "Atenção";
    case "investigation":
      return "Investigação";
    case "info":
      return "Informação";
  }
}

function confidenceLabel(level: CampaignInsight["confidence"]) {
  switch (level) {
    case "high":
      return "Alta";
    case "medium":
      return "Média";
    case "low":
      return "Baixa";
  }
}

function baseInsight(
  partial: Omit<
    CampaignInsight,
  "categoryLabel" | "confidenceLabel" | "followUp"
  >,
  followUps: InsightFollowUpState,
): CampaignInsight {
  return {
    ...partial,
    categoryLabel: categoryLabel(partial.category),
    confidenceLabel: confidenceLabel(partial.confidence),
    followUp: followUps[partial.id] ?? "pending",
  };
}

type KeywordWithAdsConversions = KeywordAnalysisRow & { conversions?: number };

export function buildCampaignInsights(input: {
  keywords: KeywordAnalysisRow[];
  keywordImportRows: KeywordWithAdsConversions[];
  campaignRows: CampaignTableRow[];
  spend: number | null;
  adsConversions: number | null;
  contactCount: number | null;
  periodAligned: boolean;
  followUps: InsightFollowUpState;
}): CampaignInsight[] {
  const insights: CampaignInsight[] = [];

  const keywordSpendRows = input.keywords.filter((row) => row.spend > 0);
  const avgCostPerConversion =
    input.adsConversions && input.adsConversions > 0 && input.spend
      ? input.spend / input.adsConversions
      : null;

  const importByKeyword = new Map(
    input.keywordImportRows.map((row) => [row.keyword.toLowerCase(), row]),
  );

  for (const row of keywordSpendRows) {
    const adsRow = importByKeyword.get(row.keyword.toLowerCase());
    const adsConversions = adsRow?.conversions ?? 0;
    if (row.spend >= 40 && adsConversions === 0 && row.adClicks >= 3) {
      insights.push(
        baseInsight(
          {
            id: `kw-waste:${row.keyword}`,
            title: "Revisar eficiência da palavra-chave",
            category: "attention",
            evidence: `${formatCurrencyDetailed(row.spend)} · ${formatNumber(row.adClicks)} cliques · 0 conversões no Ads`,
            explanation:
              "Há investimento e tráfego registrados no Google Ads, mas nenhuma conversão atribuída pela plataforma no período.",
            hypothesis:
              "A busca pode estar atraindo cliques pouco qualificados ou a conversão não está sendo medida corretamente.",
            suggestedAction:
              "Revise a correspondência, o anúncio e a página de destino antes de decidir pausar.",
            potentialImpact: "Redução de desperdício de mídia",
            confidence: row.adClicks >= 8 ? "medium" : "low",
            priority: 70 + Math.min(20, row.spend / 10),
            dataSources: ["Google Ads · palavras-chave"],
          },
          input.followUps,
        ),
      );
    }

    if (
      avgCostPerConversion &&
      row.adClicks >= 5 &&
      adsConversions > 0
    ) {
      const rowCpa = row.spend / adsConversions;
      if (rowCpa < avgCostPerConversion * 0.75) {
        insights.push(
          baseInsight(
            {
              id: `kw-expand:${row.keyword}`,
              title: "Possível expansão de palavra-chave",
              category: "opportunity",
              evidence: `CPA ${formatCurrencyDetailed(rowCpa)} vs média ${formatCurrencyDetailed(avgCostPerConversion)}`,
              explanation:
                "O custo por conversão desta palavra está abaixo da média das palavras com volume no período.",
              hypothesis:
                "Ampliar cobertura ou lance pode trazer mais conversões com eficiência semelhante.",
              suggestedAction:
                "Teste aumento gradual de lance ou variações de anúncio para esta busca.",
              potentialImpact: "Mais conversões com CPA controlado",
              confidence: row.adClicks >= 10 ? "medium" : "low",
              priority: 60,
              dataSources: ["Google Ads · palavras-chave"],
            },
            input.followUps,
          ),
        );
      }
    }

    if (row.adClicks >= 10 && (row.siteActions ?? 0) === 0) {
      insights.push(
        baseInsight(
          {
            id: `kw-gap:${row.keyword}`,
            title: "Muitos cliques e poucos contatos rastreados",
            category: "investigation",
            evidence: `${formatNumber(row.adClicks)} cliques no Ads · ${formatNumber(row.siteActions ?? 0)} contatos no Fractal`,
            explanation:
              "O volume de cliques não se converte em contatos identificados pelo rastreador nesta palavra.",
            hypothesis:
              "Pode haver desalinhamento de UTMs, fricção na landing ou defasagem de período entre as fontes.",
            suggestedAction:
              "Confira UTMs na URL final e compare o funil da landing para este tráfego.",
            potentialImpact: null,
            confidence: "medium",
            priority: 55,
            dataSources: ["Google Ads · palavras-chave", "Fractal · rastreador"],
          },
          input.followUps,
        ),
      );
    }
  }

  for (const campaign of input.campaignRows) {
    if (
      campaign.clicks >= 20 &&
      campaign.trackedContacts !== null &&
      campaign.trackedContacts === 0
    ) {
      insights.push(
        baseInsight(
          {
            id: `lp-issue:${campaign.id}`,
            title: "Possível problema na landing page",
            category: "attention",
            evidence: `${formatNumber(campaign.clicks)} cliques · 0 contatos rastreados`,
            explanation:
              "A campanha gera visitas mensuráveis, mas o rastreador não registrou contatos no mesmo escopo.",
            hypothesis:
              "CTAs pouco visíveis, lentidão ou mensagem desalinhada podem estar reduzindo o contato.",
            suggestedAction:
              "Revise a página de destino principal e eventos de WhatsApp/formulário.",
            potentialImpact: "Melhoria de taxa de contato",
            confidence: input.periodAligned ? "medium" : "low",
            priority: 75,
            dataSources: ["Google Ads", "Fractal · rastreador"],
          },
          input.followUps,
        ),
      );
    }

    if (
      campaign.costPerContact !== null &&
      input.spend &&
      campaign.trackedContacts &&
      campaign.trackedContacts >= 2
    ) {
      const avg =
        input.contactCount && input.contactCount > 0
          ? input.spend / input.contactCount
          : null;
      if (avg && campaign.costPerContact < avg * 0.8) {
        insights.push(
          baseInsight(
            {
              id: `camp-promising:${campaign.id}`,
              title: "Campanha promissora por custo por contato",
              category: "opportunity",
              evidence: `Custo por contato ${formatCurrencyDetailed(campaign.costPerContact)}`,
              explanation:
                "Com atribuição no mesmo período, o custo por contato rastreado está abaixo da média geral.",
              hypothesis:
                "Escalar budget ou replicar criativos desta campanha pode melhorar o resultado global.",
              suggestedAction:
                "Monitore por mais dias e avalie aumento controlado de investimento.",
              potentialImpact: "Eficiência de aquisição",
              confidence: "medium",
              priority: 65,
              dataSources: ["Google Ads", "Fractal · rastreador"],
            },
            input.followUps,
          ),
        );
      }
    }
  }

  if (
    input.spend !== null &&
    input.spend > 200 &&
    (input.adsConversions ?? 0) === 0 &&
    (input.contactCount ?? 0) === 0
  ) {
    insights.push(
      baseInsight(
        {
          id: "waste-campaign",
          title: "Possível desperdício de investimento",
          category: "attention",
          evidence: `${formatCurrencyDetailed(input.spend)} sem conversões ou contatos mensuráveis`,
          explanation:
            "Nem o Google Ads nem o Fractal registraram resultados no escopo analisado.",
          hypothesis:
            "Tracking incompleto, campanha pausada no meio do período ou público inadequado.",
          suggestedAction:
            "Valide tags de conversão, status das campanhas e relevância do público.",
          potentialImpact: "Proteção de budget",
          confidence: input.periodAligned ? "medium" : "low",
          priority: 80,
          dataSources: ["Google Ads", "Fractal"],
        },
        input.followUps,
      ),
    );
  }

  return insights
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 24);
}

/** Normaliza linhas de keyword para o motor de insights (alias). */
export function keywordRowsForInsights(
  rows: ReturnType<typeof keywordsFromImport>,
) {
  return rows.map((row) => ({
    keyword: row.keyword ?? "—",
    matchType: row.matchType ?? "—",
    spend: row.spend,
    impressions: row.impressions,
    adClicks: row.clicks,
    ctr: row.impressions > 0 ? (row.clicks / row.impressions) * 100 : null,
    cpc: row.clicks > 0 ? row.spend / row.clicks : null,
    adsConversions: row.conversions,
    costPerAdsConversion:
      row.conversions > 0 ? row.spend / row.conversions : null,
    siteActions: null as number | null,
    costPerAction: null as number | null,
    situation: "no_tracker" as const,
    situationLabel: "",
    conversions: row.conversions,
  }));
}