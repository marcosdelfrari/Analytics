import type { TrackingWindow } from "@/lib/report-period";

export type GoogleAdsReportType =
  | "campaign"
  | "keyword"
  | "ad"
  | "location"
  | "search_term"
  | "unknown";

export type ParsedGoogleAdsImport = {
  reportType: GoogleAdsReportType;
  fileName: string;
  currency: string;
  periodFrom: string | null;
  periodTo: string | null;
  campaignNames: string[];
  rows: ParsedGoogleAdsRow[];
  totals: {
    spend: number;
    clicks: number;
    impressions: number;
    conversions: number;
  };
};

export type ParsedGoogleAdsRow = {
  campaign?: string;
  keyword?: string;
  matchType?: string;
  status?: string;
  adTitle?: string;
  adGroup?: string;
  finalUrl?: string;
  searchTerm?: string;
  location?: string;
  spend: number;
  clicks: number;
  impressions: number;
  conversions: number;
};

export type KeywordSituation =
  | "validated"
  | "text"
  | "review"
  | "no_tracker";

export type CommercialOutcome =
  | "pending"
  | "contact_received"
  | "qualified"
  | "quote_sent"
  | "sale";

export type CampaignAnalysisKpi = {
  id: "investment" | "visits" | "contact_actions" | "cost_per_action";
  label: string;
  value: string;
  hint: string;
  state: "measured" | "pending" | "unavailable";
};

export type CampaignReadingAction = {
  id: string;
  title: string;
  detail: string;
  actionLabel: string;
  actionTab: CampaignAnalysisTab;
};

export type CampaignReading = {
  headline: string;
  summary: string;
  actions: CampaignReadingAction[];
};

export type MeasuredMetric = {
  id: string;
  label: string;
  value: string;
  hint: string;
};

export type CampaignAnalysisTab =
  | "overview"
  | "journey"
  | "campaigns"
  | "keywords"
  | "audience"
  | "opportunities"
  | "contacts"
  | "data";

export type InsightCategory =
  | "opportunity"
  | "attention"
  | "investigation"
  | "info";

export type InsightFollowUp = "pending" | "testing" | "applied" | "dismissed";

export type CampaignInsight = {
  id: string;
  title: string;
  category: InsightCategory;
  categoryLabel: string;
  evidence: string;
  explanation: string;
  hypothesis: string;
  suggestedAction: string;
  potentialImpact: string | null;
  confidence: "high" | "medium" | "low";
  confidenceLabel: string;
  priority: number;
  dataSources: string[];
  followUp: InsightFollowUp;
};

export type AttributionCoverage = {
  contactsWithOrigin: number;
  contactsWithoutOrigin: number;
  contactsAttributedToCampaign: number;
  contactsWeakAdOrKeyword: number;
  attributionRule: string;
};

export type CampaignTableRow = {
  id: string;
  level: "campaign" | "ad_group" | "ad";
  name: string;
  status?: string;
  spend: number;
  impressions: number;
  clicks: number;
  ctr: number | null;
  cpc: number | null;
  adsConversions: number;
  costPerAdsConversion: number | null;
  trackedVisitors: number | null;
  trackedContacts: number | null;
  contactRate: number | null;
  costPerContact: number | null;
  children?: CampaignTableRow[];
};

export type LocationTableRow = {
  location: string;
  spend: number;
  clicks: number;
  impressions: number;
  ctr: number | null;
  adsConversions: number;
  costPerAdsConversion: number | null;
};

export type JourneyFunnelStep = {
  id: string;
  label: string;
  count: number;
  rateFromPrevious: number | null;
  dropOff: number | null;
};

export type IntelligenceOverviewMetrics = {
  googleAds: {
    spend: number | null;
    impressions: number | null;
    clicks: number | null;
    ctr: number | null;
    cpc: number | null;
    adsConversions: number | null;
    costPerAdsConversion: number | null;
  };
  fractal: {
    uniqueVisitors: number | null;
    sessions: number | null;
    /** Cliques no botão WhatsApp registrados no site (não implica conversa iniciada). */
    whatsappClicks: number | null;
    formEvents: number | null;
    whatsappClickRate: number | null;
    costPerWhatsappClick: number | null;
  };
};

export type CampaignIntelligenceMeta = {
  importedAt: string | null;
  expiresAt: string | null;
  expiresInLabel: string | null;
  expired: boolean;
  intersectionPeriod: TrackingWindow | null;
  periodAligned: boolean;
  /** Filtro de campanha da URL não batia com o CSV; métricas usam o arquivo inteiro. */
  importScopeRelaxed: boolean;
  attribution: AttributionCoverage | null;
  opportunitiesSummary: { total: number; highPriority: number };
};

export type KeywordAnalysisRow = {
  keyword: string;
  matchType: string;
  spend: number;
  impressions: number;
  adClicks: number;
  ctr: number | null;
  cpc: number | null;
  adsConversions: number;
  costPerAdsConversion: number | null;
  siteActions: number | null;
  costPerAction: number | null;
  situation: KeywordSituation;
  situationLabel: string;
};

export type OverviewChartSeries = {
  spendVsContacts: { spend: number | null; contacts: number | null } | null;
  campaignEfficiency: Array<{
    name: string;
    spend: number;
    costPerContact: number | null;
    contacts: number | null;
  }>;
  spendDistribution: Array<{ name: string; spend: number; share: number }>;
};

export type JourneyAnalytics = {
  topPaths: Array<{ path: string; pageviews: number; conversions: number }>;
  topEvents: Array<{ name: string; count: number }>;
  medianMinutesToContact: number | null;
};

export type ContactActionRow = {
  id: string;
  kind: "whatsapp" | "form" | "other";
  title: string;
  at: string;
  path: string;
  product?: string;
  actionPlace?: string;
  campaign: string;
  utmTermLabel: string;
  commercialOutcome: CommercialOutcome;
  attribution: Array<[string, string]>;
  visitorId?: string | null;
  deviceType?: string | null;
  contextProperties?: Record<string, string>;
};

export type AnalysisSourceState = "ok" | "partial" | "missing" | "empty";

export type ValidationItem = {
  id: string;
  severity: "info" | "warning" | "error";
  title: string;
  detail: string;
};

export type ImportSummary = {
  id: string;
  fileName: string;
  reportType: GoogleAdsReportType;
  periodLabel: string;
  importedAt: string;
  campaignHint: string;
};

export type SourceComparison = {
  googleAds: {
    periodLabel: string;
    spend: string;
    clicks: string;
    impressions: string;
    ctr: string;
    conversions: string;
  } | null;
  site: {
    periodLabel: string;
    visits: string;
    contactActions: string;
    actionDates: string;
    clickDate: string;
  } | null;
};

export type CampaignAnalysisView = {
  demo: boolean;
  campaign: string;
  campaignOptions: string[];
  trackingWindow: TrackingWindow;
  reportWindow: TrackingWindow | null;
  periodAligned: boolean;
  actionDateLabel: string | null;
  sources: {
    site: AnalysisSourceState;
    googleAds: AnalysisSourceState;
    commercial: AnalysisSourceState;
  };
  sourceLabels: {
    site: string;
    googleAds: string;
    commercial: string;
  };
  kpis: CampaignAnalysisKpi[];
  mediaDetails: {
    clicks: number | null;
    impressions: number | null;
    ctr: number | null;
    cpc: number | null;
    adsConversions: number | null;
  };
  reading: CampaignReading;
  measured: MeasuredMetric[];
  keywords: KeywordAnalysisRow[];
  contacts: ContactActionRow[];
  validations: ValidationItem[];
  sourceComparison: SourceComparison;
  imports: ImportSummary[];
  spendCoverage: {
    campaignTotal: number;
    keywordTotal: number;
    unexplained: number;
    keywordClicks: number;
    campaignClicks: number;
  } | null;
  updatedAt: string | null;
  intelligence?: {
    meta: CampaignIntelligenceMeta;
    overview: IntelligenceOverviewMetrics;
    charts: OverviewChartSeries;
    journeyAnalytics: JourneyAnalytics;
    campaignRows: CampaignTableRow[];
    locationRows: LocationTableRow[];
    funnel: JourneyFunnelStep[];
    insights: CampaignInsight[];
  };
};

export type ImportValidationRow = {
  id: string;
  fileName: string;
  reportType: GoogleAdsReportType;
  reportTypeLabel: string;
  periodLabel: string;
  accountHint: string;
  rowCount: number;
  status: "ok" | "warning" | "error";
  messages: string[];
};