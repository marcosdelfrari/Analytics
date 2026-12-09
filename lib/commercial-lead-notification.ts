import { orderedParamEntries } from "@/lib/tracking-attribution";
import { utmSourcePlatform } from "@/lib/utm-platform";

export type CommercialLeadKind = "whatsapp" | "form" | "other";

export type CommercialLeadNotificationField = {
  label: string;
  value: string;
};

export type CommercialLeadNotificationView = {
  headline: string;
  productInterest?: string;
  fields: CommercialLeadNotificationField[];
  technicalNote: string;
};

export const COMMERCIAL_LEAD_NOTIFICATION_EXAMPLE: CommercialLeadNotificationView =
  {
    headline: "Novo clique no WhatsApp",
    productInterest: "Camiseta Oversized",
    fields: [
      { label: "Origem", value: "Google Ads" },
      { label: "Campanha", value: "Linha Estudantil 2027" },
      { label: "Grupo", value: "Formaturas" },
      { label: "Anúncio", value: "Pesquisa 01" },
      { label: "Palavra-chave", value: "camisas de formando" },
      { label: "Dispositivo", value: "Celular" },
      { label: "Local do clique", value: "Card do produto" },
    ],
    technicalNote:
      "Visitante: c17f7f97 · IDs da campanha, grupo e anúncio armazenados para análise.",
  };

function recordStrings(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(record)) {
    if (typeof entry === "string" || typeof entry === "number") {
      out[key] = String(entry).trim();
    }
  }
  return out;
}

function displayValue(raw: string | undefined) {
  const value = raw?.trim() ?? "";
  if (!value || value === "—") return null;
  return value;
}

function headlineForKind(kind: CommercialLeadKind) {
  if (kind === "whatsapp") return "Novo clique no WhatsApp";
  if (kind === "form") return "Novo envio de formulário";
  return "Nova ação de contato";
}

function capitalizeWord(word: string) {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function humanizeToken(value: string) {
  return value
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => capitalizeWord(part.toLowerCase()))
    .join(" ");
}

export function resolveOriginLabel(params: Record<string, string>) {
  if (params.gclid?.trim() || params.gad_campaignid?.trim()) {
    return "Google Ads";
  }
  if (params.fbclid?.trim()) return "Meta Ads";

  const platform = utmSourcePlatform(params.utm_source ?? "");
  const medium = (params.utm_medium ?? "").toLowerCase();

  if (platform === "google") {
    if (medium === "organic") return "Google · Busca orgânica";
    return "Google Ads";
  }
  if (platform === "meta") {
    if (medium === "organic" || medium === "social") return "Meta · Redes sociais";
    return "Meta Ads";
  }

  const source = params.utm_source?.trim();
  if (!source) {
    if (params.utm_medium === "referral") return "Indicação";
    return "Acesso direto";
  }
  if (medium === "organic") return `${humanizeToken(source)} · Orgânico`;
  if (medium === "referral") return "Indicação";
  if (medium === "cpc" || medium === "paid") return humanizeToken(source);

  return humanizeToken(source);
}

function resolveDeviceLabel(deviceType: string | null | undefined) {
  const raw = deviceType?.trim().toLowerCase() ?? "";
  if (raw === "mobile") return "Celular";
  if (raw === "desktop") return "Computador";
  if (raw === "tablet") return "Tablet";
  if (!raw || raw === "unknown") return null;
  return capitalizeWord(raw);
}

function resolveAdGroup(_params: Record<string, string>, properties: Record<string, string>) {
  return (
    properties.grupo ??
    properties.grupo_anuncio ??
    properties.ad_group ??
    properties.adgroup ??
    null
  );
}

function resolveAdName(params: Record<string, string>, properties: Record<string, string>) {
  return (
    properties.anuncio ??
    properties.ad ??
    properties.criativo ??
    properties.anuncio_nome ??
    params.utm_content ??
    null
  );
}

function buildTechnicalNote(
  visitorId: string | null | undefined,
  params: Record<string, string>,
) {
  const short = visitorId?.trim().slice(0, 8);
  const stored: string[] = [];
  if (params.gad_campaignid) stored.push("campanha");
  if (params.gclid || params.gbraid || params.wbraid) stored.push("clique Google");
  if (params.fbclid) stored.push("clique Meta");
  if (params.utm_campaign) stored.push("UTM");

  const visitorPart = short ? `Visitante: ${short}` : "Visitante não identificado";
  const idsPart =
    stored.length > 0
      ? `IDs de ${stored.join(", ")} armazenados para análise.`
      : "Parâmetros de clique armazenados para análise.";

  return `${visitorPart} · ${idsPart}`;
}

export type BuildCommercialLeadNotificationInput = {
  kind: CommercialLeadKind;
  params?: unknown;
  properties?: unknown;
  visitorId?: string | null;
  deviceType?: string | null;
};

/** Transforma coleta bruta em linguagem comercial para alertas e prévias. */
export function buildCommercialLeadNotification(
  input: BuildCommercialLeadNotificationInput,
): CommercialLeadNotificationView {
  const params = recordStrings(input.params);
  const properties = recordStrings(input.properties);

  const product =
    properties.produto ??
    properties.product ??
    properties.produto_interesse ??
    undefined;

  const fields: CommercialLeadNotificationField[] = [];
  const pushField = (label: string, value: string | null | undefined) => {
    const shown = displayValue(value ?? undefined);
    if (shown) fields.push({ label, value: shown });
  };

  pushField("Origem", resolveOriginLabel(params));
  pushField(
    "Campanha",
    params.utm_campaign ? humanizeToken(params.utm_campaign) : null,
  );
  pushField("Grupo", resolveAdGroup(params, properties));
  pushField("Anúncio", resolveAdName(params, properties));
  pushField(
    "Palavra-chave",
    params.utm_term ? humanizeToken(params.utm_term) : null,
  );
  pushField("Dispositivo", resolveDeviceLabel(input.deviceType));

  const clickPlace =
    properties.local ??
    properties.botao ??
    properties.contexto ??
    properties.origem;
  if (clickPlace && !clickPlace.toLowerCase().includes("formulario")) {
    pushField("Local do clique", clickPlace);
  } else if (input.kind === "form") {
    pushField("Local do clique", "Formulário no site");
  }

  return {
    headline: headlineForKind(input.kind),
    productInterest: displayValue(product) ?? undefined,
    fields,
    technicalNote: buildTechnicalNote(input.visitorId, params),
  };
}

/** Lista técnica completa para depuração (não protagoniza na notificação). */
export function commercialNotificationTechnicalEntries(
  params: unknown,
): Array<[string, string]> {
  return orderedParamEntries(params);
}