"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { CampaignImportModal } from "@/app/components/campaign-import-modal";
import type { InsightFollowUpState } from "@/lib/campaign-analysis/import-storage";
import type {
  CampaignAnalysisTab,
  CampaignAnalysisView,
  CampaignInsight,
  CampaignTableRow,
  GoogleAdsReportType,
  ParsedGoogleAdsImport,
} from "@/lib/campaign-analysis/types";
import {
  formatCurrencyDetailed,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import {
  canExportIntelligence,
  downloadIntelligenceCsv,
} from "@/lib/campaign-analysis/export-intelligence";
import { formatRangeLabel } from "@/lib/report-period";

const TABS: { id: CampaignAnalysisTab; label: string }[] = [
  { id: "overview", label: "Visão geral" },
  { id: "journey", label: "Jornada" },
  { id: "campaigns", label: "Campanhas" },
  { id: "keywords", label: "Palavras-chave" },
  { id: "audience", label: "Público" },
  { id: "opportunities", label: "Oportunidades" },
];

const subTabClass = (selected: boolean) =>
  `relative inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[12px] font-medium transition ${
    selected
      ? "border-foreground text-foreground"
      : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
  }`;

export function CampaignIntelligencePanel({
  view,
  alignPeriodHref,
  companyId,
  importProps,
}: {
  view: CampaignAnalysisView;
  alignPeriodHref: string | null;
  companyId?: string;
  importProps: {
    existing: Array<{
      reportType: GoogleAdsReportType;
      periodFrom: string | null;
      periodTo: string | null;
      campaignName: string;
    }>;
    busy: boolean;
    onImport: (
      files: Array<{ fileName: string; parsed: ParsedGoogleAdsImport }>,
    ) => Promise<void>;
    onClear: () => void;
    onFollowUp: (insightId: string, state: CampaignInsight["followUp"]) => void;
  };
}) {
  const [tab, setTab] = useState<CampaignAnalysisTab>("overview");
  const [importOpen, setImportOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const intel = view.intelligence;
  const hasImports = view.imports.length > 0;
  const expired = intel?.meta.expired;

  const exportEnabled = canExportIntelligence(view);

  const periodLabel = useMemo(() => {
    if (intel?.meta.intersectionPeriod) {
      return formatRangeLabel(
        intel.meta.intersectionPeriod.from,
        intel.meta.intersectionPeriod.to,
      );
    }
    if (view.reportWindow) {
      return formatRangeLabel(view.reportWindow.from, view.reportWindow.to);
    }
    return formatRangeLabel(view.trackingWindow.from, view.trackingWindow.to);
  }, [intel?.meta.intersectionPeriod, view.reportWindow, view.trackingWindow]);

  return (
    <>
      <section className="rounded-xl border border-border bg-surface px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Inteligência · Google Ads + Fractal
            </p>
            <p className="text-[14px] font-medium text-foreground">{periodLabel}</p>
            <CampaignFilter view={view} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {intel?.meta.importedAt ? (
              <span className="text-[11px] text-muted-foreground">
                Importado{" "}
                {new Intl.DateTimeFormat("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(intel.meta.importedAt))}
              </span>
            ) : null}
            {intel?.meta.expiresInLabel ? (
              <span
                className={`rounded border px-2 py-0.5 text-[10.5px] ${
                  expired
                    ? "border-red-500/40 text-red-400"
                    : "border-border text-muted-foreground"
                }`}
              >
                {intel.meta.expiresInLabel}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => downloadIntelligenceCsv(view)}
              disabled={!exportEnabled || importProps.busy}
              title="CSV com visão geral, palavras-chave, campanhas, locais e ações do site"
              className="rounded-lg border border-border px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-surface-elevated disabled:opacity-50"
            >
              Exportar
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              disabled={!companyId || view.demo}
              className="rounded-lg border border-border px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-surface-elevated disabled:opacity-50"
            >
              Importar dados
            </button>
            {hasImports ? (
              <button
                type="button"
                onClick={importProps.onClear}
                disabled={importProps.busy}
                className="rounded-lg border border-border px-3 py-1.5 text-[12px] text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                Limpar importados
              </button>
            ) : null}
          </div>
        </div>

        {!intel?.meta.periodAligned && alignPeriodHref ? (
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11.5px] text-amber-200/90">
            Período do rastreador e dos CSVs não coincidem.{" "}
            <Link href={alignPeriodHref} className="underline">
              Alinhar período
            </Link>
          </p>
        ) : null}

        {expired ? (
          <p className="mt-3 rounded-lg border border-red-500/30 px-3 py-2 text-[11.5px] text-red-300">
            Os dados importados expiraram. Importe novamente para continuar a
            análise.
          </p>
        ) : null}

        {intel?.meta.importScopeRelaxed ? (
          <p className="mt-3 rounded-lg border border-border px-3 py-2 text-[11.5px] text-muted-foreground">
            O filtro de campanha não correspondia ao CSV importado; as métricas
            do Google Ads refletem o arquivo completo. Ajuste o seletor de campanha
            ou o parâmetro na URL.
          </p>
        ) : null}
      </section>

      <nav
        className="mt-4 flex gap-1 overflow-x-auto border-b border-border"
        aria-label="Abas de inteligência"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={subTabClass(tab === item.id)}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="mt-4">
        {!hasImports && !view.demo ? (
          <Card className="mt-2 flex flex-col items-center justify-center px-6 py-16 text-center">
            <p className="text-[14px] font-medium text-foreground">
              Nenhum relatório importado
            </p>
            <p className="mt-2 max-w-md text-[12px] leading-relaxed text-muted-foreground">
              Importe campanha, anúncios, palavras-chave e locais do mesmo período.
            </p>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="mt-4 rounded-lg border border-foreground/40 bg-foreground px-4 py-2 text-[12px] font-medium text-background"
            >
              Importar dados
            </button>
          </Card>
        ) : null}

        {tab === "overview" ? <OverviewTab view={view} intel={intel} /> : null}
        {tab === "journey" ? <JourneyTab view={view} intel={intel} /> : null}
        {tab === "campaigns" ? (
          <CampaignsTab
            rows={intel?.campaignRows ?? []}
            expanded={expanded}
            onToggle={(id) =>
              setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))
            }
          />
        ) : null}
        {tab === "keywords" ? <KeywordsTab view={view} /> : null}
        {tab === "audience" ? (
          <AudienceTab locations={intel?.locationRows ?? []} view={view} />
        ) : null}
        {tab === "opportunities" ? (
          <OpportunitiesTab
            insights={intel?.insights ?? []}
            onFollowUp={importProps.onFollowUp}
          />
        ) : null}
      </div>

      {companyId ? (
        <CampaignImportModal
          open={importOpen}
          companyId={companyId}
          existing={importProps.existing}
          busy={importProps.busy}
          onClose={() => setImportOpen(false)}
          onConfirm={importProps.onImport}
        />
      ) : null}
    </>
  );
}

function CampaignFilter({ view }: { view: CampaignAnalysisView }) {
  const router = useRouter();
  if (view.campaignOptions.length === 0) return null;

  return (
    <label className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px]">
      <span className="text-muted-foreground">Campanha</span>
      <select
        value={view.campaign}
        onChange={(event) => {
          const url = new URL(window.location.href);
          const value = event.target.value;
          if (value) url.searchParams.set("campanha", value);
          else url.searchParams.delete("campanha");
          if (!url.searchParams.get("tipo")) url.searchParams.set("tipo", "google");
          router.replace(`${url.pathname}?${url.searchParams.toString()}`);
        }}
        className="max-w-full rounded border border-border bg-background px-2 py-1 text-[11px] text-foreground"
      >
        {view.campaignOptions.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function OverviewTab({
  view,
  intel,
}: {
  view: CampaignAnalysisView;
  intel: CampaignAnalysisView["intelligence"];
}) {
  const g = intel?.overview.googleAds;
  const f = intel?.overview.fractal;
  const charts = intel?.charts;
  const attr = intel?.meta.attribution;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <MetricGroup title="Google Ads — Aquisição">
          <Metric label="Investimento" value={fmtMoney(g?.spend)} />
          <Metric label="Impressões" value={fmtNum(g?.impressions)} />
          <Metric label="Cliques" value={fmtNum(g?.clicks)} />
          <Metric label="CTR" value={fmtPct(g?.ctr)} />
          <Metric label="CPC médio" value={fmtMoney(g?.cpc)} />
          <Metric label="Conversões (Ads)" value={fmtNum(g?.adsConversions)} />
          <Metric
            label="Custo / conv. Ads"
            value={fmtMoney(g?.costPerAdsConversion)}
          />
        </MetricGroup>
        <MetricGroup title="Fractal — Comportamento no site">
          <Metric label="Visitantes únicos" value={fmtNum(f?.uniqueVisitors)} />
          <Metric label="Sessões" value={fmtNum(f?.sessions)} />
          <Metric
            label="Cliques no WhatsApp"
            value={fmtNum(f?.whatsappClicks)}
            hint="Registro do clique no botão; não mede conversa no app"
          />
          <Metric label="Eventos de formulário" value={fmtNum(f?.formEvents)} />
          <Metric
            label="Taxa de clique no WhatsApp"
            value={fmtPct(f?.whatsappClickRate)}
          />
          <Metric
            label="Custo por clique no WhatsApp"
            value={fmtMoney(f?.costPerWhatsappClick ?? null)}
            hint={
              f?.costPerWhatsappClick == null
                ? "Requer período alinhado e cliques atribuíveis à campanha"
                : undefined
            }
          />
        </MetricGroup>
      </div>

      {charts?.spendVsContacts ? (
        <Card className="px-4 py-3">
          <p className="text-[12px] font-medium text-foreground">
            Investimento vs cliques no WhatsApp
          </p>
          <div className="mt-3 space-y-2 text-[11px]">
            <BarRow
              label="Investimento (Ads)"
              value={charts.spendVsContacts.spend ?? 0}
              max={Math.max(
                charts.spendVsContacts.spend ?? 0,
                charts.spendVsContacts.contacts ?? 0,
                1,
              )}
              format={(n) => formatCurrencyDetailed(n)}
            />
            <BarRow
              label="Cliques no WhatsApp (Fractal)"
              value={charts.spendVsContacts.contacts ?? 0}
              max={Math.max(
                charts.spendVsContacts.spend ?? 0,
                charts.spendVsContacts.contacts ?? 0,
                1,
              )}
              format={(n) => formatNumber(n)}
            />
          </div>
        </Card>
      ) : null}

      {charts && charts.spendDistribution.length > 0 ? (
        <Card className="px-4 py-3">
          <p className="mb-2 text-[12px] font-medium text-foreground">
            Distribuição de investimento
          </p>
          <div className="space-y-1.5">
            {charts.spendDistribution.map((row) => (
              <BarRow
                key={row.name}
                label={row.name}
                value={row.spend}
                max={charts.spendDistribution[0]!.spend}
                format={(n) => formatCurrencyDetailed(n)}
                suffix={formatPercent(row.share, 1)}
              />
            ))}
          </div>
        </Card>
      ) : null}

      {charts && charts.campaignEfficiency.length > 0 ? (
        <Card className="px-4 py-3">
          <p className="mb-2 text-[12px] font-medium text-foreground">
            Eficiência por campanha (custo por clique no WhatsApp)
          </p>
          <ul className="space-y-1 text-[11px] text-muted-foreground">
            {charts.campaignEfficiency.map((row) => (
              <li key={row.name} className="flex justify-between gap-2">
                <span className="truncate text-foreground">{row.name}</span>
                <span>
                  {row.costPerContact !== null
                    ? formatCurrencyDetailed(row.costPerContact)
                    : "—"}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {attr ? (
        <Card className="px-4 py-3 text-[11px]">
          <p className="font-medium text-foreground">Cobertura de atribuição</p>
          <p className="mt-1 text-muted-foreground">{attr.attributionRule}</p>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            <li>Com origem: {formatNumber(attr.contactsWithOrigin)}</li>
            <li>Sem origem: {formatNumber(attr.contactsWithoutOrigin)}</li>
            <li>Na campanha filtrada: {formatNumber(attr.contactsAttributedToCampaign)} ações</li>
            <li>Sem termo UTM: {formatNumber(attr.contactsWeakAdOrKeyword)}</li>
          </ul>
        </Card>
      ) : null}

      {view.validations.length > 0 ? (
        <Card className="divide-y divide-border">
          {view.validations.map((item) => (
            <MotionValidation key={item.id} item={item} />
          ))}
        </Card>
      ) : null}
    </div>
  );
}

function JourneyTab({
  view,
  intel,
}: {
  view: CampaignAnalysisView;
  intel: CampaignAnalysisView["intelligence"];
}) {
  const steps = intel?.funnel ?? [];
  const journey = intel?.journeyAnalytics;
  return (
    <div className="space-y-4">
      <Card className="px-4 py-3">
        <p className="text-[12px] font-medium text-foreground">Funil</p>
        {steps.length === 0 ? (
          <p className="mt-2 text-[11.5px] text-muted-foreground">
            Sem dados do rastreador no período.
          </p>
        ) : (
          <ol className="mt-3 space-y-2">
            {steps.map((step, index) => (
              <li
                key={step.id}
                className="flex flex-wrap justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-[11.5px]"
              >
                <span>
                  {index + 1}. {step.label}
                </span>
                <span className="text-muted-foreground">
                  {formatNumber(step.count)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="px-4 py-3">
          <p className="text-[12px] font-medium text-foreground">
            Páginas mais acessadas
          </p>
          <ul className="mt-2 space-y-1 text-[11px]">
            {(journey?.topPaths ?? []).map((row) => (
              <li key={row.path} className="flex justify-between gap-2">
                <span className="truncate text-foreground">{row.path}</span>
                <span className="text-muted-foreground">
                  {formatNumber(row.pageviews)} pv
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="px-4 py-3">
          <p className="text-[12px] font-medium text-foreground">
            Eventos mais frequentes
          </p>
          <ul className="mt-2 space-y-1 text-[11px]">
            {(journey?.topEvents ?? []).map((row) => (
              <li key={row.name} className="flex justify-between gap-2">
                <span className="truncate text-foreground">{row.name}</span>
                <span className="text-muted-foreground">
                  {formatNumber(row.count)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card className="px-4 py-3">
        <p className="text-[12px] font-medium text-foreground">
          Ações no site ({view.contacts.length})
        </p>
        <ul className="mt-2 max-h-80 space-y-2 overflow-y-auto text-[11px]">
          {view.contacts.map((contact) => (
            <li key={contact.id} className="rounded-lg border border-border px-3 py-2">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{contact.title}</span>
                {contact.visitorId ? (
                  <Link
                    href={`/rastreamento?visitante=${encodeURIComponent(contact.visitorId)}`}
                    className="text-muted-foreground underline"
                  >
                    {contact.visitorId.slice(0, 8)}
                  </Link>
                ) : null}
              </div>
              <p className="text-muted-foreground">
                {contact.campaign} · {contact.path}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function CampaignsTab({
  rows,
  expanded,
  onToggle,
}: {
  rows: CampaignTableRow[];
  expanded: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  if (rows.length === 0) {
    return (
      <p className="text-[12px] text-muted-foreground">
        Importe relatório de campanha ou anúncios.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[840px] text-left text-[11px]">
        <thead className="border-b border-border bg-surface-elevated/40 text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Nome</th>
            <th className="px-3 py-2">Investimento</th>
            <th className="px-3 py-2">Cliques</th>
            <th className="px-3 py-2">Conv. Ads</th>
            <th className="px-3 py-2">Cliques WA</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <CampaignRow
              key={row.id}
              row={row}
              depth={0}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CampaignRow({
  row,
  depth,
  expanded,
  onToggle,
}: {
  row: CampaignTableRow;
  depth: number;
  expanded: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  const hasChildren = Boolean(row.children?.length);
  const open = expanded[row.id];
  return (
    <>
      <tr className="border-b border-border/70">
        <td className="px-3 py-2" style={{ paddingLeft: 12 + depth * 12 }}>
          {hasChildren ? (
            <button type="button" onClick={() => onToggle(row.id)} className="mr-1">
              {open ? "▾" : "▸"}
            </button>
          ) : null}
          {row.name}
        </td>
        <td className="px-3 py-2">{formatCurrencyDetailed(row.spend)}</td>
        <td className="px-3 py-2">{formatNumber(row.clicks)}</td>
        <td className="px-3 py-2">{formatNumber(row.adsConversions)}</td>
        <td className="px-3 py-2">
          {row.trackedContacts !== null
            ? formatNumber(row.trackedContacts)
            : "—"}
        </td>
      </tr>
      {hasChildren && open
        ? row.children!.map((child) => (
            <CampaignRow
              key={child.id}
              row={child}
              depth={depth + 1}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))
        : null}
    </>
  );
}

function KeywordsTab({ view }: { view: CampaignAnalysisView }) {
  if (view.keywords.length === 0) {
    return (
      <p className="text-[12px] text-muted-foreground">
        Importe o CSV de palavras-chave.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[960px] text-left text-[11px]">
        <thead className="border-b border-border bg-surface-elevated/40 text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Palavra-chave</th>
            <th className="px-3 py-2">Tipo</th>
            <th className="px-3 py-2">Investimento</th>
            <th className="px-3 py-2">CTR</th>
            <th className="px-3 py-2">CPC</th>
            <th className="px-3 py-2">Cliques</th>
            <th className="px-3 py-2">Conv. Ads</th>
            <th className="px-3 py-2">Custo / conv.</th>
            <th className="px-3 py-2">Cliques WA</th>
            <th className="px-3 py-2">Vínculo Fractal</th>
          </tr>
        </thead>
        <tbody>
          {view.keywords.map((row) => (
            <tr key={row.keyword} className="border-b border-border/70">
              <td className="px-3 py-2">{row.keyword}</td>
              <td className="px-3 py-2 text-muted-foreground">{row.matchType}</td>
              <td className="px-3 py-2">{formatCurrencyDetailed(row.spend)}</td>
              <td className="px-3 py-2">
                {row.ctr !== null ? formatPercent(row.ctr, 2) : "—"}
              </td>
              <td className="px-3 py-2">
                {row.cpc !== null ? formatCurrencyDetailed(row.cpc) : "—"}
              </td>
              <td className="px-3 py-2">{formatNumber(row.adClicks)}</td>
              <td className="px-3 py-2">{formatNumber(row.adsConversions)}</td>
              <td className="px-3 py-2">
                {row.costPerAdsConversion !== null
                  ? formatCurrencyDetailed(row.costPerAdsConversion)
                  : "—"}
              </td>
              <td className="px-3 py-2">
                {row.siteActions !== null ? formatNumber(row.siteActions) : "—"}
              </td>
              <td className="px-3 py-2 text-muted-foreground">
                {row.situationLabel}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AudienceTab({
  locations,
  view,
}: {
  locations: NonNullable<CampaignAnalysisView["intelligence"]>["locationRows"];
  view: CampaignAnalysisView;
}) {
  const devices = new Map<string, number>();
  for (const c of view.contacts) {
    const label = c.deviceType ?? "Não informado";
    devices.set(label, (devices.get(label) ?? 0) + 1);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="px-4 py-3">
        <p className="text-[12px] font-medium">Locais (Google Ads)</p>
        <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto text-[11px]">
          {locations.length === 0 ? (
            <li className="text-muted-foreground">Importe o relatório de locais.</li>
          ) : (
            locations.map((row) => (
              <li key={row.location} className="flex justify-between gap-2">
                <span>{row.location}</span>
                <span className="text-muted-foreground">
                  {formatCurrencyDetailed(row.spend)}
                </span>
              </li>
            ))
          )}
        </ul>
      </Card>
      <Card className="px-4 py-3">
        <p className="text-[12px] font-medium">Dispositivos nos contatos</p>
        <ul className="mt-2 space-y-1 text-[11px]">
          {[...devices.entries()].map(([label, count]) => (
            <li key={label} className="flex justify-between text-muted-foreground">
              <span>{label}</span>
              <span>{count}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function OpportunitiesTab({
  insights,
  onFollowUp,
}: {
  insights: CampaignInsight[];
  onFollowUp: (id: string, state: CampaignInsight["followUp"]) => void;
}) {
  if (insights.length === 0) {
    return (
      <p className="text-[12px] text-muted-foreground">
        Nenhuma oportunidade com os dados atuais.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-[11px] text-muted-foreground">
        Hipóteses determinísticas — o acompanhamento expira com os dados locais.
      </p>
      {insights.map((insight) => (
        <article
          key={insight.id}
          className="rounded-xl border border-border bg-surface px-4 py-3"
        >
          <h3 className="text-[13px] font-medium">{insight.title}</h3>
          <p className="mt-1 text-[11px] text-emerald-400/90">{insight.evidence}</p>
          <p className="mt-2 text-[11.5px] text-muted-foreground">
            {insight.explanation}
          </p>
          <select
            className="mt-3 rounded border border-border bg-background px-2 py-1 text-[11px]"
            value={insight.followUp}
            onChange={(e) =>
              onFollowUp(insight.id, e.target.value as CampaignInsight["followUp"])
            }
          >
            <option value="pending">Pendente</option>
            <option value="testing">Em teste</option>
            <option value="applied">Aplicado</option>
            <option value="dismissed">Descartado</option>
          </select>
        </article>
      ))}
    </div>
  );
}

function MetricGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">{children}</div>
    </Card>
  );
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div>
      <p className="text-[10.5px] text-muted-foreground">{label}</p>
      <p className="text-[15px] font-semibold text-foreground">{value}</p>
      {hint ? <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`rounded-xl border border-border bg-surface ${className ?? ""}`}>
      {children}
    </div>
  );
}

function MotionValidation({
  item,
}: {
  item: CampaignAnalysisView["validations"][number];
}) {
  return (
    <div className="px-4 py-2.5 text-[11px]">
      <p className="font-medium text-foreground">{item.title}</p>
      <p className="mt-0.5 text-muted-foreground">{item.detail}</p>
    </div>
  );
}

function fmtMoney(v: number | null | undefined) {
  return v !== null && v !== undefined ? formatCurrencyDetailed(v) : "—";
}

function fmtNum(v: number | null | undefined) {
  return v !== null && v !== undefined ? formatNumber(v) : "—";
}

function fmtPct(v: number | null | undefined) {
  return v !== null && v !== undefined ? formatPercent(v, 2) : "—";
}

function BarRow({
  label,
  value,
  max,
  format,
  suffix,
}: {
  label: string;
  value: number;
  max: number;
  format: (n: number) => string;
  suffix?: string;
}) {
  const width = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div>
      <div className="mb-0.5 flex justify-between gap-2 text-muted-foreground">
        <span className="truncate">{label}</span>
        <span className="shrink-0 text-foreground">
          {format(value)}
          {suffix ? ` · ${suffix}` : ""}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-border/80">
        <div
          className="h-full rounded-full bg-foreground/70"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}