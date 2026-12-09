import {
  humanizeToken,
  resolveOriginLabel,
} from "@/lib/commercial-lead-notification";
import { isSiteConversionEvent } from "@/lib/tracking-events";

export type VisitorJourneyStep = {
  id: string;
  title: string;
  detail?: string;
};

export type VisitorJourneyView = {
  id: string;
  visitorId: string | null;
  visitorLabel: string;
  sourceLine: string;
  commercialIntent: boolean;
  lastAt: string;
  steps: VisitorJourneyStep[];
  illustrative?: boolean;
};

export type JourneyHitInput = {
  id: string;
  at: string;
  kind: string;
  name: string;
  path: string;
  visitorId: string | null;
  params: Array<[string, string]>;
  properties: Array<[string, string]>;
};

export const VISITOR_JOURNEY_EXAMPLE: VisitorJourneyView = {
  id: "example",
  visitorId: "c17f7f97-demo",
  visitorLabel: "c17f7f97",
  sourceLine: "Google Ads · Linha Estudantil 2027",
  commercialIntent: true,
  lastAt: new Date().toISOString(),
  illustrative: true,
  steps: [
    {
      id: "ex-1",
      title: "Acessou /estudantil",
      detail: "Palavra-chave: camisa terceirão",
    },
    {
      id: "ex-2",
      title: "Visualizou a copy Terceirão",
      detail: "O último ano não volta.",
    },
    {
      id: "ex-3",
      title: "Visualizou modelos",
      detail: "Origem: sitelink oversized",
    },
    {
      id: "ex-4",
      title: "Demonstrou interesse",
      detail: "Produto: Camiseta Oversized",
    },
    {
      id: "ex-5",
      title: "Clicou no WhatsApp",
      detail: "Contexto: card do produto",
    },
  ],
};

function paramsFromHit(hit: JourneyHitInput) {
  return Object.fromEntries(hit.params);
}

function propsFromHit(hit: JourneyHitInput) {
  return Object.fromEntries(hit.properties);
}

function visitorShort(id: string | null) {
  if (!id) return "Anônimo";
  return id.length > 12 ? id.slice(0, 8) : id.slice(0, 12);
}

function mergeParams(hits: JourneyHitInput[]) {
  const merged: Record<string, string> = {};
  for (const hit of hits) {
    for (const [key, value] of hit.params) {
      if (!merged[key]) merged[key] = value;
    }
  }
  return merged;
}

function sourceLineFromParams(params: Record<string, string>) {
  const origin = resolveOriginLabel(params);
  const campaign = params.utm_campaign?.trim();
  if (campaign) {
    return `${origin} · ${humanizeToken(campaign)}`;
  }
  return origin;
}

function isWhatsAppStep(props: Record<string, string>, eventName: string) {
  const botao = (props.botao ?? "").toLowerCase();
  if (botao.includes("whatsapp")) return true;
  return isSiteConversionEvent(eventName) && botao.includes("whatsapp");
}

function journeyStepFromHit(hit: JourneyHitInput): VisitorJourneyStep {
  const params = paramsFromHit(hit);
  const props = propsFromHit(hit);

  if (hit.kind === "pageview") {
    const term = params.utm_term?.trim();
    return {
      id: hit.id,
      title: `Acessou ${hit.path}`,
      detail: term ? `Palavra-chave: ${humanizeToken(term)}` : undefined,
    };
  }

  if (isWhatsAppStep(props, hit.name)) {
    const context =
      props.local?.trim() ||
      props.contexto?.trim() ||
      props.botao?.trim() ||
      "página";
    return {
      id: hit.id,
      title: "Clicou no WhatsApp",
      detail: `Contexto: ${context}`,
    };
  }

  const copy = props.copy?.trim() || props.copia?.trim();
  if (copy) {
    const phrase =
      props.frase?.trim() ||
      props.texto?.trim() ||
      props.subtitulo?.trim() ||
      props.headline?.trim();
    return {
      id: hit.id,
      title: `Visualizou a copy ${copy}`,
      detail: phrase || undefined,
    };
  }

  const eventLower = hit.name.toLowerCase();
  const secao = (props.secao ?? props.section ?? "").toLowerCase();
  if (
    secao.includes("modelo") ||
    eventLower.includes("modelo") ||
    props.visualizacao === "modelos"
  ) {
    const sitelink =
      params.sitelink?.trim() ||
      params.utm_content?.trim() ||
      props.origem?.trim();
    return {
      id: hit.id,
      title: "Visualizou modelos",
      detail: sitelink
        ? `Origem: sitelink ${humanizeToken(sitelink)}`
        : undefined,
    };
  }

  const product = props.produto?.trim() || props.product?.trim();
  if (product) {
    return {
      id: hit.id,
      title: "Demonstrou interesse",
      detail: `Produto: ${product}`,
    };
  }

  const origem = (props.origem ?? "").toLowerCase();
  if (origem.includes("formulario") || origem.includes("formulário")) {
    return {
      id: hit.id,
      title: "Enviou formulário",
      detail: props.local ? `Contexto: ${props.local}` : undefined,
    };
  }

  const detailParts = Object.entries(props)
    .slice(0, 4)
    .map(([key, value]) => `${humanizeToken(key)}: ${value}`);
  return {
    id: hit.id,
    title: humanizeToken(hit.name),
    detail: detailParts.length > 0 ? detailParts.join(" · ") : undefined,
  };
}

const MAX_JOURNEYS = 40;

/** Encerra uma jornada quando o visitante converte (WhatsApp, formulário, etc.). */
function isJourneyMilestoneHit(hit: JourneyHitInput): boolean {
  if (hit.kind === "pageview") return false;
  const props = propsFromHit(hit);
  if (isWhatsAppStep(props, hit.name)) return true;
  if (isSiteConversionEvent(hit.name)) return true;
  const origem = (props.origem ?? "").toLowerCase();
  return origem.includes("formulario") || origem.includes("formulário");
}

function splitHitsIntoJourneySessions(hits: JourneyHitInput[]): JourneyHitInput[][] {
  const sessions: JourneyHitInput[][] = [];
  let current: JourneyHitInput[] = [];
  for (const hit of hits) {
    current.push(hit);
    if (isJourneyMilestoneHit(hit)) {
      sessions.push(current);
      current = [];
    }
  }
  if (current.length > 0) sessions.push(current);
  return sessions;
}

/** Pageviews iguais em sequência (refresh, reenvio do pixel) viram um único passo. */
export function collapseConsecutiveJourneySteps(
  steps: VisitorJourneyStep[],
): VisitorJourneyStep[] {
  const collapsed: VisitorJourneyStep[] = [];
  for (const step of steps) {
    const prev = collapsed[collapsed.length - 1];
    if (
      prev &&
      prev.title === step.title &&
      (prev.detail ?? "") === (step.detail ?? "")
    ) {
      continue;
    }
    collapsed.push(step);
  }
  return collapsed;
}

function commercialIntentFromSession(
  steps: VisitorJourneyStep[],
  lastHit: JourneyHitInput,
): boolean {
  const lastProps = propsFromHit(lastHit);
  return (
    steps.some((step) => step.title === "Clicou no WhatsApp") ||
    steps.some((step) => step.title === "Enviou formulário") ||
    isWhatsAppStep(lastProps, lastHit.name) ||
    isSiteConversionEvent(lastHit.name)
  );
}

export type BuildVisitorJourneysOptions = {
  /**
   * Quando definido, mantém só sessões que incluem um hit deste evento
   * (útil no histórico de um evento — evita listar visitas do mesmo visitante sem o evento).
   */
  anchorEventName?: string;
};

function sessionIncludesEventName(
  sessionHits: JourneyHitInput[],
  eventName: string,
) {
  const needle = eventName.trim().toLowerCase();
  if (!needle) return true;
  return sessionHits.some(
    (hit) =>
      hit.kind !== "pageview" &&
      hit.name.trim().toLowerCase() === needle,
  );
}

/** Agrupa hits do período em jornadas cronológicas por visitante. */
export function buildVisitorJourneys(
  hits: JourneyHitInput[],
  options?: BuildVisitorJourneysOptions,
): VisitorJourneyView[] {
  const groups = new Map<string, JourneyHitInput[]>();

  for (const hit of hits) {
    const key = hit.visitorId?.trim() || `anon:${hit.id}`;
    const bucket = groups.get(key) ?? [];
    bucket.push(hit);
    groups.set(key, bucket);
  }

  const journeys: VisitorJourneyView[] = [];

  for (const [groupKey, groupHits] of groups) {
    const ordered = [...groupHits].sort(
      (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
    );

    for (const [sessionIndex, sessionHits] of splitHitsIntoJourneySessions(
      ordered,
    ).entries()) {
      if (sessionHits.length === 0) continue;
      if (
        options?.anchorEventName &&
        !sessionIncludesEventName(sessionHits, options.anchorEventName)
      ) {
        continue;
      }

      const steps = collapseConsecutiveJourneySteps(
        sessionHits.map((hit) => journeyStepFromHit(hit)),
      );
      if (steps.length === 0) continue;

      const last = sessionHits[sessionHits.length - 1];
      const commercialIntent = commercialIntentFromSession(steps, last);
      const sessionParams = mergeParams(sessionHits);

      journeys.push({
        id:
          sessionIndex === 0
            ? groupKey
            : `${groupKey}:${sessionIndex}:${last.id}`,
        visitorId: sessionHits[0]?.visitorId ?? null,
        visitorLabel: visitorShort(sessionHits[0]?.visitorId ?? null),
        sourceLine: sourceLineFromParams(sessionParams),
        commercialIntent,
        lastAt: last.at,
        steps,
      });
    }
  }

  return journeys
    .sort(
      (a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime(),
    )
    .slice(0, MAX_JOURNEYS);
}