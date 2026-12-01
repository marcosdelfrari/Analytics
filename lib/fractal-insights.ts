import { formatNumber, formatPercent } from "@/lib/format";
import { formatRangeLabel } from "@/lib/report-period";
import { trackingTotalsForFilter } from "@/lib/tracking-filter-totals";
import type { SiteTrackingAnalytics } from "@/lib/tracking-analytics-shared";
import {
  conversionRatePercent,
  shouldExcludeFromLandingInsights,
} from "@/lib/tracking-events";
import type { ReportMediaFilter, TrackingMediaOrigin } from "@/lib/utm-platform";

export type InsightPriority = "high" | "medium" | "opportunity";

export type FractalActionTarget =
  | { kind: "tab"; tab: "events"; label: string }
  | { kind: "link"; href: string; label: string };

export type FractalInsightItem = {
  id: string;
  priority: InsightPriority;
  /** Ação direta e curta (1 linha). */
  title: string;
  /** Dado curto que justifica a ação (ex: "48 visitas · 0 contatos"). */
  metric: string;
  /** Passo prático em 1 frase curta. */
  step: string;
  target?: FractalActionTarget;
};

export type FractalReading = {
  headline: string;
  summary: string;
};

export type FractalObservation = {
  id: string;
  title: string;
  detail: string;
};

export type FractalInsightsReport = {
  status: "empty" | "attention" | "healthy" | "strong";
  /** Título da lista de ações. */
  headline: string;
  reading: FractalReading;
  observations: FractalObservation[];
  actions: FractalInsightItem[];
};

export const FRACTAL_STATUS_LABEL: Record<FractalInsightsReport["status"], string> =
  {
    empty: "Sem dados",
    attention: "Precisa atenção",
    healthy: "Estável",
    strong: "Forte",
  };

const MEDIA_LABEL: Record<ReportMediaFilter, string> = {
  all: "no site",
  google: "no Google Ads",
  meta: "no Meta Ads",
  other: "em outras origens",
  none: "sem UTM",
};

const ORIGIN_LABEL: Record<TrackingMediaOrigin, string> = {
  google: "Google Ads",
  meta: "Meta Ads",
  other: "Outras origens",
  none: "Sem UTM",
};

function priorityRank(priority: InsightPriority): number {
  if (priority === "high") return 0;
  if (priority === "medium") return 1;
  return 2;
}

function channelStats(
  tracking: SiteTrackingAnalytics,
  origin: TrackingMediaOrigin,
) {
  return {
    origin,
    label: ORIGIN_LABEL[origin],
    ...trackingTotalsForFilter(tracking, origin),
  };
}

function landingPaths(tracking: SiteTrackingAnalytics) {
  return tracking.byPath.filter(
    (row) => !shouldExcludeFromLandingInsights(row.path),
  );
}

function buildFractalReading(
  tracking: SiteTrackingAnalytics | null,
  filter: ReportMediaFilter,
  totals: ReturnType<typeof trackingTotalsForFilter>,
  status: FractalInsightsReport["status"],
): FractalReading {
  if (!tracking?.ready) {
    return {
      headline: "Coleta ainda não está ativa",
      summary:
        "Com o script instalado, você vê visitas, eventos, UTMs e recomendações automáticas neste painel.",
    };
  }

  const period = formatRangeLabel(tracking.range.from, tracking.range.to);
  const scope = filter === "all" ? "no site" : MEDIA_LABEL[filter];

  if (totals.pageviews === 0) {
    return {
      headline: `Nenhuma visita ${scope} em ${period}`,
      summary:
        "Confira se o script está no ar e se o domínio está liberado em Script e Pixel.",
    };
  }

  if (totals.conversions === 0) {
    return {
      headline: `${formatNumber(totals.pageviews)} visitas ${scope} · sem conversões ainda`,
      summary:
        "O tráfego chegou; o próximo passo é facilitar contato (WhatsApp/formulário) e conferir se os eventos disparam.",
    };
  }

  if (status === "strong") {
    return {
      headline: `${formatPercent(totals.conversionRate)} de conversão em ${period}`,
      summary: `${formatNumber(totals.conversions)} contatos em ${formatNumber(totals.pageviews)} visitas ${scope}. Vale escalar o que já funciona e manter UTMs padronizadas.`,
    };
  }

  if (status === "attention") {
    return {
      headline: `${formatNumber(totals.conversions)} conversões · taxa de ${formatPercent(totals.conversionRate)}`,
      summary: `Entre ${period}, há sinais de melhoria em páginas, canais ou rastreamento. Abaixo estão leituras do período e ações sugeridas.`,
    };
  }

  return {
    headline: `${formatNumber(totals.pageviews)} visitas e ${formatNumber(totals.conversions)} conversões ${scope}`,
    summary: `Período ${period}. Taxa de ${formatPercent(totals.conversionRate)} — acompanhe canais e páginas para ganhar eficiência.`,
  };
}

function collectFractalObservations(
  tracking: SiteTrackingAnalytics,
  filter: ReportMediaFilter,
  totals: ReturnType<typeof trackingTotalsForFilter>,
): FractalObservation[] {
  const observations: FractalObservation[] = [];

  const period = formatRangeLabel(tracking.range.from, tracking.range.to);
  observations.push({
    id: "period-volume",
    title: "Volume no período",
    detail: `${formatNumber(totals.pageviews)} visitas · ${formatNumber(totals.events)} eventos · ${formatNumber(totals.conversions)} conversões (${period}).`,
  });

  if (filter === "all" && totals.pageviews >= 10) {
    const channels = (["google", "meta", "other", "none"] as TrackingMediaOrigin[])
      .map((origin) => ({
        origin,
        label: ORIGIN_LABEL[origin],
        ...trackingTotalsForFilter(tracking, origin),
      }))
      .filter((item) => item.pageviews > 0)
      .sort((a, b) => b.pageviews - a.pageviews);

    const leader = channels[0];
    if (leader) {
      const share = (leader.pageviews / totals.pageviews) * 100;
      const convLine =
        leader.conversions > 0
          ? ` · ${formatPercent(leader.conversionRate)} conv.`
          : "";
      observations.push({
        id: "channel-leader",
        title: "Canal com mais visitas",
        detail: `${leader.label} concentra ${formatPercent(share)} das visitas${convLine}.`,
      });
    }

    const bestConvChannel = channels
      .filter((item) => item.pageviews >= 10 && item.conversions > 0)
      .sort((a, b) => b.conversionRate - a.conversionRate)[0];
    if (
      bestConvChannel &&
      (!leader || bestConvChannel.origin !== leader.origin)
    ) {
      observations.push({
        id: "channel-best-conv",
        title: "Melhor taxa por origem",
        detail: `${bestConvChannel.label}: ${formatPercent(bestConvChannel.conversionRate)} (${formatNumber(bestConvChannel.conversions)} contatos).`,
      });
    }
  }

  const bestLanding = landingPaths(tracking)
    .filter((row) => row.pageviews >= 10 && (row.conversions ?? 0) > 0)
    .map((row) => ({
      path: row.path,
      pageviews: row.pageviews,
      conversions: row.conversions ?? 0,
      rate: conversionRatePercent(row.pageviews, row.conversions ?? 0),
    }))
    .sort((a, b) => b.rate - a.rate || b.conversions - a.conversions)[0];

  if (bestLanding) {
    observations.push({
      id: "best-landing",
      title: "Landing que mais converte",
      detail: `${bestLanding.path} · ${formatPercent(bestLanding.rate)} (${formatNumber(bestLanding.conversions)}/${formatNumber(bestLanding.pageviews)}).`,
    });
  }

  const topEntry = tracking.byPath
    .filter((row) => row.landings >= 5)
    .sort((a, b) => b.landings - a.landings)[0];
  if (topEntry && topEntry.path !== bestLanding?.path) {
    observations.push({
      id: "top-entry",
      title: "Principal porta de entrada",
      detail: `${topEntry.path} com ${formatNumber(topEntry.landings)} primeiras visitas no período.`,
    });
  }

  const topCampaign = tracking.topUtmCampaigns[0];
  if (topCampaign) {
    observations.push({
      id: "top-campaign",
      title: "Campanha UTM em destaque",
      detail: `«${topCampaign.label}» · ${formatNumber(topCampaign.pageviews)} visitas · ${formatNumber(topCampaign.conversions)} conv.`,
    });
  }

  const topTerm = tracking.topUtmTerms[0];
  if (topTerm && topTerm.label !== topCampaign?.label) {
    observations.push({
      id: "top-term",
      title: "Termo UTM mais frequente",
      detail: `«${topTerm.label}» · ${formatNumber(topTerm.pageviews)} visitas · ${formatNumber(topTerm.conversions)} conv.`,
    });
  }

  const topEvent = tracking.eventsByName[0];
  if (topEvent && topEvent.count > 0 && totals.events > 0) {
    const share = (topEvent.count / totals.events) * 100;
    observations.push({
      id: "top-event",
      title: "Evento mais disparado",
      detail: `${topEvent.name} em ${formatNumber(topEvent.count)} ocorrências (${formatPercent(share)} dos eventos).`,
    });
  }

  const mobileRow = tracking.byDevice.find((row) =>
    /mobile|celular|smartphone/i.test(row.label),
  );
  const totalDeviceViews = tracking.byDevice.reduce(
    (sum, row) => sum + row.pageviews,
    0,
  );
  if (mobileRow && totalDeviceViews >= 20) {
    const mobileShare = (mobileRow.pageviews / totalDeviceViews) * 100;
    const mobileRate = conversionRatePercent(
      mobileRow.pageviews,
      mobileRow.conversions,
    );
    observations.push({
      id: "device-mobile",
      title: "Participação mobile",
      detail: `${formatPercent(mobileShare)} das visitas no celular · ${formatPercent(mobileRate)} de conversão no dispositivo.`,
    });
  }

  if (tracking.points.length >= 4) {
    const mid = Math.floor(tracking.points.length / 2);
    const older = tracking.points.slice(0, mid);
    const recent = tracking.points.slice(mid);
    const avgOlder =
      older.reduce((sum, row) => sum + row.pageviews, 0) / older.length;
    const avgRecent =
      recent.reduce((sum, row) => sum + row.pageviews, 0) / recent.length;
    if (avgOlder >= 1) {
      const change = ((avgRecent - avgOlder) / avgOlder) * 100;
      if (Math.abs(change) >= 10) {
        observations.push({
          id: "traffic-trend",
          title: change > 0 ? "Visitas em alta" : "Visitas em queda",
          detail: `Média diária ${change > 0 ? "subiu" : "caiu"} ~${formatPercent(Math.abs(change), 0)} entre a primeira e a segunda metade do período.`,
        });
      }
    }
  }

  if (filter === "all" && totals.pageviews >= 15) {
    const noneTotals = trackingTotalsForFilter(tracking, "none");
    const identifiedShare =
      ((totals.pageviews - noneTotals.pageviews) / totals.pageviews) * 100;
    if (identifiedShare < 95) {
      observations.push({
        id: "utm-coverage",
        title: "Cobertura de UTM",
        detail: `${formatPercent(identifiedShare)} das visitas têm origem identificada; ${formatPercent(100 - identifiedShare)} chegaram sem UTM.`,
      });
    }
  }

  const seen = new Set<string>();
  return observations.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  }).slice(0, 6);
}

function emptyReading(
  headline: string,
  summary: string,
): FractalReading {
  return { headline, summary };
}

export function buildFractalInsights(
  tracking: SiteTrackingAnalytics | null,
  filter: ReportMediaFilter = "all",
): FractalInsightsReport {
  if (!tracking || !tracking.ready) {
    return {
      status: "empty",
      headline: "Ative a coleta para receber ações prontas",
      reading: emptyReading(
        "Coleta ainda não está ativa",
        "Instale o script para ver leituras do site, UTMs e pontos de atenção aqui.",
      ),
      observations: [],
      actions: [
        {
          id: "setup-script",
          priority: "high",
          title: "Instale e teste o script da Fractal no site",
          metric: "Sem visitas registradas",
          step: "Copie o código em Script e Pixel e faça um teste ao vivo.",
          target: {
            kind: "link",
            href: "/rastreamento",
            label: "Script e Pixel",
          },
        },
        {
          id: "check-utm",
          priority: "medium",
          title: "Coloque UTM nos links dos anúncios",
          metric: "Identificação de canais",
          step: "Gere os links finais antes de subir novas campanhas.",
          target: {
            kind: "link",
            href: "/parametros",
            label: "Parâmetros UTM",
          },
        },
      ],
    };
  }

  const totals = trackingTotalsForFilter(tracking, filter);
  const eventsByName =
    filter === "all"
      ? tracking.eventsByName
      : tracking.byPlatform[filter].eventsByName;
  const totalEventsCount = eventsByName.reduce((sum, row) => sum + row.count, 0);

  if (totals.pageviews === 0) {
    const period = formatRangeLabel(tracking.range.from, tracking.range.to);
    return {
      status: "empty",
      headline: `Sem visitas ${MEDIA_LABEL[filter]} neste período`,
      reading: emptyReading(
        `Nenhuma visita ${MEDIA_LABEL[filter]} em ${period}`,
        "Verifique instalação do script, domínio autorizado e se houve acesso real no intervalo.",
      ),
      observations: [],
      actions: [
        filter === "all"
          ? {
              id: "verify-install",
              priority: "high",
              title: "Confirme se o script está ativo no site",
              metric: "0 visitas no período",
              step: "Verifique o domínio permitido e teste o disparo ao vivo.",
              target: {
                kind: "link",
                href: "/rastreamento",
                label: "Testar script",
              },
            }
          : {
              id: "fix-channel-utm",
              priority: "high",
              title: `Adicione UTM nas campanhas ${MEDIA_LABEL[filter]}`,
              metric: "0 visitas atribuídas",
              step: "Preencha utm_source e utm_campaign na URL final do anúncio.",
              target: {
                kind: "link",
                href: "/parametros",
                label: "Gerar UTM",
              },
            },
      ],
    };
  }

  const actions: FractalInsightItem[] = [];

  // 1. Zero conversões ou conversão baixa
  if (totals.pageviews >= 15 && totals.conversions === 0) {
    const topPage = landingPaths(tracking)[0];
    actions.push({
      id: "zero-conversions",
      priority: "high",
      title: topPage
        ? `Coloque o botão de contato no topo de ${topPage.path}`
        : "Deixe o botão de contato visível logo na primeira tela",
      metric: `${formatNumber(totals.pageviews)} visitas · 0 conversões`,
      step: "Deixe WhatsApp ou formulário visível sem o usuário precisar rolar.",
      target: {
        kind: "link",
        href: "/organizacao/formularios",
        label: "Formulários",
      },
    });
  } else if (totals.pageviews >= 30 && totals.conversionRate < 2) {
    actions.push({
      id: "low-conversion-rate",
      priority: "high",
      title: "Alinhe o título da página com o anúncio e simplifique o contato",
      metric: `${formatPercent(totals.conversionRate)} de conversão (${formatNumber(totals.conversions)}/${formatNumber(totals.pageviews)})`,
      step: "Reduza campos do formulário e deixe um botão fixo de WhatsApp.",
      target: { kind: "tab", tab: "events", label: "Ver eventos" },
    });
  }

  // 2. Nenhum evento disparado
  if (totals.pageviews >= 15 && totalEventsCount === 0) {
    actions.push({
      id: "no-events-tracked",
      priority: "high",
      title: "Ative o rastreamento de cliques no WhatsApp e formulário",
      metric: `${formatNumber(totals.pageviews)} visitas · 0 eventos`,
      step: "Verifique em Script e Pixel se os eventos de clique estão ativos.",
      target: {
        kind: "link",
        href: "/rastreamento",
        label: "Configurar",
      },
    });
  }

  // 3. Página com vazamento de tráfego
  const leakyPage = landingPaths(tracking)
    .filter((row) => row.pageviews >= 15)
    .map((row) => {
      const conversions = row.conversions ?? 0;
      const rate = row.pageviews > 0 ? (conversions / row.pageviews) * 100 : 0;
      return { ...row, conversions, rate };
    })
    .sort((a, b) => {
      if (a.conversions === 0 && b.conversions > 0) return -1;
      if (b.conversions === 0 && a.conversions > 0) return 1;
      return b.pageviews - a.pageviews;
    })
    .find(
      (row) =>
        row.conversions === 0 ||
        (totals.conversionRate > 0 && row.rate < totals.conversionRate * 0.5),
    );

  if (leakyPage && totals.conversions > 0) {
    actions.push({
      id: "leaky-landing-page",
      priority: "high",
      title: `Revise a página ${leakyPage.path}`,
      metric: `${formatNumber(leakyPage.pageviews)} visitas · ${formatNumber(leakyPage.conversions)} conversões`,
      step: "Abra no celular, cheque velocidade e deixe a oferta + CTA no topo.",
      target: { kind: "link", href: "/relatorios", label: "Ver páginas" },
    });
  }

  // 4. Tráfego sem UTM
  if (filter === "all" && totals.pageviews >= 15) {
    const noneTotals = trackingTotalsForFilter(tracking, "none");
    const noneShare = (noneTotals.pageviews / totals.pageviews) * 100;
    if (noneShare >= 30 && noneTotals.pageviews >= 10) {
      actions.push({
        id: "missing-utm",
        priority: noneShare >= 50 ? "high" : "medium",
        title: "Coloque UTM nos links sem origem identificada",
        metric: `${formatPercent(noneShare)} das visitas sem UTM`,
        step: "Padronize utm_source e utm_campaign nos anúncios e bio.",
        target: { kind: "link", href: "/parametros", label: "Gerar UTM" },
      });
    }
  }

  // 5. Mobile convertendo menos que Desktop
  const mobileRow = tracking.byDevice.find((row) =>
    /mobile|celular|smartphone/i.test(row.label),
  );
  const desktopRow = tracking.byDevice.find((row) =>
    /desktop|computador/i.test(row.label),
  );
  if (mobileRow && mobileRow.pageviews >= 15) {
    const totalDeviceViews = tracking.byDevice.reduce(
      (sum, row) => sum + row.pageviews,
      0,
    );
    const mobileShare =
      totalDeviceViews > 0 ? (mobileRow.pageviews / totalDeviceViews) * 100 : 0;
    const mobileRate =
      mobileRow.pageviews > 0
        ? (mobileRow.conversions / mobileRow.pageviews) * 100
        : 0;
    const desktopRate =
      desktopRow && desktopRow.pageviews > 0
        ? (desktopRow.conversions / desktopRow.pageviews) * 100
        : 0;

    if (
      mobileShare >= 55 &&
      (mobileRow.conversions === 0 ||
        (desktopRate > 0 && mobileRate < desktopRate * 0.6))
    ) {
      actions.push({
        id: "mobile-experience",
        priority: "medium",
        title: "Ajuste o site para celular",
        metric: `${formatPercent(mobileShare)} no mobile · ${formatPercent(mobileRate)} conv.`,
        step: "Enxugue o formulário no mobile e fixe o botão de WhatsApp.",
        target: { kind: "link", href: "/relatorios", label: "Ver tráfego" },
      });
    }
  }

  // 6. Muitos cliques, poucas conversões
  if (
    totalEventsCount >= 20 &&
    totals.conversions > 0 &&
    totals.conversions / totalEventsCount < 0.12
  ) {
    actions.push({
      id: "high-friction",
      priority: "medium",
      title: "Encurte o caminho até o atendimento",
      metric: `${formatNumber(totalEventsCount)} eventos · ${formatNumber(totals.conversions)} conversões`,
      step: "Use mensagem pronta no WhatsApp ou formulário com até 3 campos.",
      target: { kind: "tab", tab: "events", label: "Ver eventos" },
    });
  }

  // 7. Escalar melhor página
  const bestPage = landingPaths(tracking)
    .filter((row) => row.pageviews >= 10 && (row.conversions ?? 0) >= 2)
    .map((row) => ({
      ...row,
      conversions: row.conversions ?? 0,
      rate: ((row.conversions ?? 0) / row.pageviews) * 100,
    }))
    .sort((a, b) => b.rate - a.rate)[0];

  if (bestPage && bestPage.rate >= 3) {
    actions.push({
      id: "scale-best-page",
      priority: "opportunity",
      title: `Mande mais tráfego para ${bestPage.path}`,
      metric: `Melhor página · ${formatPercent(bestPage.rate)} conv.`,
      step: "Direcione mais anúncios para ela ou replique esse layout.",
      target: { kind: "link", href: "/relatorios", label: "Ver páginas" },
    });
  }

  // 8. Escalar melhor canal
  if (filter === "all") {
    const bestChannel = (["google", "meta", "other"] as TrackingMediaOrigin[])
      .map((origin) => channelStats(tracking, origin))
      .filter((item) => item.pageviews >= 10 && item.conversions > 0)
      .sort((a, b) => b.conversionRate - a.conversionRate)[0];

    if (bestChannel) {
      actions.push({
        id: "scale-best-channel",
        priority: "opportunity",
        title: `Escale o que já converte em ${bestChannel.label}`,
        metric: `${formatPercent(bestChannel.conversionRate)} conv. · ${formatNumber(bestChannel.conversions)} contatos`,
        step:
          bestChannel.origin === "google"
            ? "Cruze os CSVs na aba Fractal + Google Ads para cortar palavras caras."
            : "Aumente verba gradualmente nos criativos que mais trazem visitas.",
        target: { kind: "link", href: "/relatorios", label: "Ver mídias" },
      });
    }
  }

  if (actions.length === 0) {
    actions.push({
      id: "keep-testing",
      priority: "opportunity",
      title: "Teste uma nova chamada principal na página",
      metric: `${formatPercent(totals.conversionRate)} de conversão`,
      step: "Rode uma variação de título ou botão de WhatsApp por 7 dias.",
      target: { kind: "tab", tab: "events", label: "Ver eventos" },
    });
  }

  actions.sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority));
  const topActions = actions.slice(0, 4);

  const hasHigh = topActions.some((item) => item.priority === "high");
  const status: FractalInsightsReport["status"] =
    totals.conversions === 0 || hasHigh
      ? "attention"
      : totals.conversionRate >= 4
        ? "strong"
        : "healthy";

  const headline =
    topActions.length === 1
      ? "1 ação recomendada para melhorar seus resultados"
      : `${topActions.length} ações recomendadas para melhorar seus resultados`;

  const reading = buildFractalReading(tracking, filter, totals, status);
  const observations = collectFractalObservations(tracking, filter, totals);

  return {
    status,
    headline,
    reading,
    observations,
    actions: topActions,
  };
}
