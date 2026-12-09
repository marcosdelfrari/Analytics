"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ReactNode } from "react";
import type {
  CampaignAnalysisTab,
  CampaignAnalysisView,
  ContactActionRow,
  KeywordAnalysisRow,
} from "@/lib/campaign-analysis/types";
import { formatCurrencyDetailed, formatNumber } from "@/lib/format";
import { FractalLeadNotificationCard } from "@/app/components/fractal-lead-notification-card";
import { buildCommercialLeadNotification } from "@/lib/commercial-lead-notification";
import {
  dateKeyToUtc,
  daysInRange,
  formatRangeLabel,
  type DateKey,
  type TrackingWindow,
} from "@/lib/report-period";

const REPORT_TYPE_LABEL: Record<string, string> = {
  campaign: "Campanha",
  keyword: "Palavras-chave",
  ad: "Anúncios",
  location: "Locais",
  search_term: "Termos de pesquisa",
  unknown: "Não identificado",
};

const TABS: { id: CampaignAnalysisTab; label: string }[] = [
  { id: "overview", label: "Visão geral" },
  { id: "keywords", label: "Palavras-chave" },
  { id: "contacts", label: "Contatos" },
  { id: "data", label: "Dados e validações" },
];

const subTabClass = (selected: boolean) =>
  `relative inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[12px] font-medium transition ${
    selected
      ? "border-foreground text-foreground"
      : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
  }`;

function formatFullDateBr(key: DateKey) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(dateKeyToUtc(key));
}

function formatWindowInstruction(window: TrackingWindow) {
  const days = daysInRange(window.from, window.to);
  const daysText = days === 1 ? "1 dia" : `${days} dias`;
  if (window.from === window.to) {
    return `${formatFullDateBr(window.from)} (${daysText})`;
  }
  return `${formatFullDateBr(window.from)} a ${formatFullDateBr(window.to)} (${daysText})`;
}

function CsvFilePicker({
  label,
  badge,
  hint,
  fileName,
  pending,
  disabled,
  busy,
  onFile,
}: {
  label: string;
  badge?: string;
  hint: string;
  fileName: string | null;
  pending: boolean;
  disabled: boolean;
  busy: boolean;
  onFile: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  function pick() {
    if (disabled || busy) return;
    inputRef.current?.click();
  }

  function applyFileList(list: FileList | null) {
    const file = list?.[0];
    if (!file || disabled || busy) return;
    onFile(file);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="min-w-0 flex-1">
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        disabled={disabled || busy}
        onChange={(event) => applyFileList(event.target.files)}
      />
      <button
        type="button"
        disabled={disabled || busy}
        onClick={pick}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!disabled && !busy) setDragOver(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled && !busy) setDragOver(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setDragOver(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          applyFileList(event.dataTransfer.files);
        }}
        className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition ${
          dragOver
            ? "border-foreground/50 bg-surface-elevated"
            : "border-border bg-background hover:border-foreground/25"
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-[12px] font-medium text-foreground">{label}</p>
            {badge ? (
              <span className="rounded bg-border/60 px-1.5 py-px text-[10px] font-normal text-muted-foreground">
                {badge}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {fileName ? fileName : hint}
          </p>
        </div>
        <span className="shrink-0 text-[11px] text-muted-foreground">
          {pending ? "Pronto" : fileName ? "Trocar" : "Selecionar"}
        </span>
      </button>
    </div>
  );
}

function formatContactWhen(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(new Date(iso))
    .replace(",", " ·");
}

function contactChannelLabel(contact: ContactActionRow) {
  if (contact.kind === "form") {
    return contact.product
      ? `Formulário · ${contact.product}`
      : contact.title.includes("·")
        ? contact.title
        : "Formulário · Página inicial";
  }
  return contact.product
    ? `WhatsApp · ${contact.product}`
    : "WhatsApp · Produto não informado";
}

export function CampaignAnalysisPanel({
  view,
  periodControls,
  alignPeriodHref,
  embedded = false,
  extraQuery,
  reportReady = true,
  localCsvImport,
}: {
  view: CampaignAnalysisView;
  periodControls?: ReactNode;
  alignPeriodHref: string | null;
  embedded?: boolean;
  extraQuery?: Record<string, string>;
  reportReady?: boolean;
  localCsvImport?: {
    enabled: boolean;
    stagedNames: { ad: string | null; keyword: string | null };
    hasPending: boolean;
    canGenerate: boolean;
    onFile: (file: File, slot: "ad" | "keyword") => void;
    onGenerate: () => void;
    onClear?: () => void;
    busy: boolean;
    flash: string | null;
  };
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<CampaignAnalysisTab>("overview");
  const [expandedContact, setExpandedContact] = useState<string | null>(null);
  const [showExportHelp, setShowExportHelp] = useState(false);

  const adsImport = useMemo(
    () =>
      view.imports.find(
        (item) => item.reportType === "ad" || item.reportType === "campaign",
      ) ?? null,
    [view.imports],
  );
  const keywordImport = useMemo(
    () => view.imports.find((item) => item.reportType === "keyword") ?? null,
    [view.imports],
  );

  const keywordsWithActions = useMemo(
    () =>
      view.keywords.filter(
        (row) => (row.siteActions ?? 0) > 0 || row.situation === "review",
      ),
    [view.keywords],
  );

  const importDisabled = !localCsvImport?.enabled || view.demo;
  const adFileName =
    localCsvImport?.stagedNames.ad ??
    (adsImport
      ? adsImport.periodLabel && adsImport.periodLabel !== "Período não informado"
        ? `${adsImport.fileName} · ${adsImport.periodLabel}`
        : adsImport.fileName
      : null);
  const keywordFileName =
    localCsvImport?.stagedNames.keyword ??
    (keywordImport
      ? keywordImport.periodLabel &&
        keywordImport.periodLabel !== "Período não informado"
        ? `${keywordImport.fileName} · ${keywordImport.periodLabel}`
        : keywordImport.fileName
      : null);

  const expectedPeriodText = formatWindowInstruction(view.trackingWindow);

  const tabCounts: Partial<Record<CampaignAnalysisTab, number>> = {
    keywords: keywordsWithActions.length,
    contacts: view.contacts.length,
    data: view.validations.length,
  };

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <h2 className="text-[12px] font-medium text-foreground">
              {embedded ? "Arquivos do Google Ads" : "Análise de campanhas"}
            </h2>
            <span className="text-[11px] text-muted-foreground">
              Google Ads · {view.sourceLabels.googleAds}
            </span>
            <span className="text-[11px] text-muted-foreground">
              Site · {view.sourceLabels.site}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {localCsvImport ? (
              <button
                type="button"
                aria-expanded={showExportHelp}
                onClick={() => setShowExportHelp((open) => !open)}
                className="rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition hover:text-foreground"
              >
                {showExportHelp ? "Ocultar passo a passo" : "Como exportar?"}
              </button>
            ) : null}
            {view.campaign && view.campaignOptions.length > 0 ? (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                Campanha
                <select
                  value={view.campaign}
                  onChange={(event) => {
                    const url = new URL(window.location.href);
                    url.searchParams.set("campanha", event.target.value);
                    if (extraQuery) {
                      for (const [k, v] of Object.entries(extraQuery)) {
                        url.searchParams.set(k, v);
                      }
                    }
                    router.push(
                      `${url.pathname}?${url.searchParams.toString()}`,
                    );
                  }}
                  className="rounded-md border border-border bg-background px-2 py-1 text-[11px] text-foreground"
                >
                  {view.campaignOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {periodControls ? (
              <div className="flex flex-wrap items-center gap-2">
                {periodControls}
              </div>
            ) : null}
          </div>
        </div>

        {localCsvImport ? (
          <div className="space-y-3 px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-background/60 px-3 py-2 text-[11.5px]">
              <p className="text-muted-foreground">
                Exporte no Google Ads o mesmo período selecionado acima:{" "}
                <span className="font-mono font-medium text-foreground">
                  {expectedPeriodText}
                </span>
              </p>
              <span className="text-[11px] text-muted">
                Se enviar outro período, você pode alinhar depois em 1 clique.
              </span>
            </div>

            {showExportHelp ? (
              <ol className="space-y-1.5 rounded-lg border border-border bg-background px-3.5 py-3 text-[11.5px] leading-relaxed text-muted-foreground">
                <li>
                  <span className="font-medium text-foreground">
                    1. Escolha o período no Google Ads:
                  </span>{" "}
                  no canto superior direito, selecione{" "}
                  <span className="font-mono text-foreground">
                    {expectedPeriodText}
                  </span>{" "}
                  (ou altere o seletor de período aqui em cima antes de baixar).
                </li>
                <li>
                  <span className="font-medium text-foreground">
                    2. Baixe o CSV de Anúncios (principal):
                  </span>{" "}
                  acesse <span className="text-foreground">Campanhas → Anúncios</span> e
                  clique em <span className="text-foreground">Fazer download → .csv</span>.
                </li>
                <li>
                  <span className="font-medium text-foreground">
                    3. Baixe o CSV de Palavras-chave (opcional):
                  </span>{" "}
                  em{" "}
                  <span className="text-foreground">
                    Públicos-alvo, palavras-chave e conteúdo → Palavras-chave de pesquisa
                  </span>
                  , clique em <span className="text-foreground">Fazer download → .csv</span>{" "}
                  para cruzar termos com os contatos do site.
                </li>
              </ol>
            ) : null}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
              <CsvFilePicker
                label="Anúncios (CSV)"
                badge="Principal"
                hint="Google Ads → Anúncios → Baixar .csv"
                fileName={adFileName}
                pending={Boolean(localCsvImport.stagedNames.ad)}
                disabled={importDisabled}
                busy={localCsvImport.busy}
                onFile={(file) => localCsvImport.onFile(file, "ad")}
              />
              <CsvFilePicker
                label="Palavras-chave (CSV)"
                badge="Opcional"
                hint="Google Ads → Palavras-chave → Baixar .csv"
                fileName={keywordFileName}
                pending={Boolean(localCsvImport.stagedNames.keyword)}
                disabled={importDisabled}
                busy={localCsvImport.busy}
                onFile={(file) => localCsvImport.onFile(file, "keyword")}
              />
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={
                    localCsvImport.busy || !localCsvImport.canGenerate
                  }
                  onClick={localCsvImport.onGenerate}
                  className="h-full min-h-[40px] rounded-lg bg-foreground px-4 text-[12px] font-medium text-background transition hover:opacity-90 disabled:opacity-35"
                >
                  {localCsvImport.busy
                    ? "Gerando…"
                    : reportReady && !localCsvImport.hasPending
                      ? "Atualizar relatório"
                      : "Gerar relatório"}
                </button>
                {localCsvImport.onClear ? (
                  <button
                    type="button"
                    disabled={localCsvImport.busy}
                    onClick={localCsvImport.onClear}
                    className="h-full min-h-[40px] rounded-lg border border-border bg-background px-3 text-[11px] text-muted-foreground transition hover:text-foreground disabled:opacity-50"
                  >
                    Limpar
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
              <span>Processado localmente neste navegador.</span>
              {localCsvImport.flash ? (
                <span className="text-foreground">{localCsvImport.flash}</span>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {!reportReady ? (
        <section className="rounded-xl border border-border bg-surface px-4 py-5">
          <p className="text-[13px] font-medium text-foreground">
            Nenhum relatório gerado ainda.
          </p>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Exporte o CSV de Anúncios do Google Ads para{" "}
            <span className="font-mono text-foreground">
              {expectedPeriodText}
            </span>
            , selecione acima e clique em{" "}
            <span className="text-foreground">Gerar relatório</span> para cruzar
            investimento, cliques e contatos do site.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {!view.periodAligned && view.reportWindow ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-[12px]">
              <div className="space-y-0.5">
                <p className="font-medium text-foreground">
                  Período do site diferente do CSV importado
                </p>
                <p className="text-[11.5px] text-muted-foreground">
                  CSV:{" "}
                  <span className="font-mono text-foreground">
                    {formatWindowInstruction(view.reportWindow)}
                  </span>
                  {" · "}Site:{" "}
                  <span className="font-mono text-foreground">
                    {expectedPeriodText}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {alignPeriodHref ? (
                  <a
                    href={alignPeriodHref}
                    className="inline-flex shrink-0 rounded-lg bg-foreground px-3 py-1.5 text-[11.5px] font-medium text-background transition hover:opacity-90"
                  >
                    Ajustar site para{" "}
                    {formatRangeLabel(
                      view.reportWindow.from,
                      view.reportWindow.to,
                    )}
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={() => setActiveTab("data")}
                  className="shrink-0 rounded-lg border border-border bg-background px-2.5 py-1.5 text-[11.5px] text-muted-foreground transition hover:text-foreground"
                >
                  Ver validações
                </button>
              </div>
            </div>
          ) : null}

          <section className="grid grid-cols-2 divide-y divide-border-subtle rounded-xl border border-border bg-surface sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {view.kpis.map((kpi) => (
              <div key={kpi.id} className="px-4 py-3.5">
                <p className="text-[11px] text-muted">{kpi.label}</p>
                <p className="mt-1 font-mono text-xl font-medium tracking-tight tabular-nums text-foreground">
                  {kpi.value}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {kpi.hint}
                </p>
              </div>
            ))}
          </section>

          <div
            className="flex max-w-full flex-wrap items-center gap-1 border-b border-border"
            role="tablist"
            aria-label="Seções da análise de campanhas"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              const count = tabCounts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={subTabClass(selected)}
                >
                  <span>{tab.label}</span>
                  {typeof count === "number" && count > 0 ? (
                    <span className="rounded bg-border/60 px-1.5 py-px font-mono text-[10px] tabular-nums text-muted-foreground">
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div role="tabpanel">
            {activeTab === "overview" ? (
              <OverviewTab view={view} onNavigate={setActiveTab} />
            ) : null}
            {activeTab === "keywords" ? (
              <KeywordsTab
                rows={keywordsWithActions}
                reportWindow={view.reportWindow}
                actionDateLabel={view.actionDateLabel}
              />
            ) : null}
            {activeTab === "contacts" ? (
              <ContactsTab
                contacts={view.contacts}
                expandedId={expandedContact}
                onToggle={(id) =>
                  setExpandedContact((current) => (current === id ? null : id))
                }
              />
            ) : null}
            {activeTab === "data" ? (
              <DataTab view={view} alignPeriodHref={alignPeriodHref} />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

function OverviewTab({
  view,
  onNavigate,
}: {
  view: CampaignAnalysisView;
  onNavigate: (tab: CampaignAnalysisTab) => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.85fr)]">
      <section className="rounded-xl border border-border bg-surface">
        <div className="border-b border-border-subtle px-4 py-2.5">
          <h3 className="text-[12px] font-medium text-foreground">Resumo</h3>
        </div>

        <div className="border-b border-border-subtle px-4 py-3.5">
          <p className="text-[14px] font-medium leading-snug text-foreground">
            {view.reading.headline}
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
            {view.reading.summary}
          </p>
        </div>

        <ul className="divide-y divide-border-subtle">
          {view.reading.actions.map((action) => (
            <li
              key={action.id}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-medium text-foreground">
                  {action.title}
                </p>
                <p className="text-[12px] leading-relaxed text-muted-foreground">
                  {action.detail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(action.actionTab)}
                className="shrink-0 text-[12px] text-muted-foreground transition hover:text-foreground"
              >
                {action.actionLabel} →
              </button>
            </li>
          ))}
        </ul>
      </section>

      <aside className="rounded-xl border border-border bg-surface">
        <div className="border-b border-border-subtle px-4 py-2.5">
          <h3 className="text-[12px] font-medium text-foreground">
            Medido no período
          </h3>
        </div>
        <ul className="divide-y divide-border-subtle">
          {view.measured.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-3 px-4 py-3"
            >
              <div>
                <p className="text-[12.5px] text-foreground">{item.label}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {item.hint}
                </p>
              </div>
              <p className="shrink-0 font-mono text-[13.5px] font-medium tabular-nums text-foreground">
                {item.value}
              </p>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

function KeywordsTab({
  rows,
  reportWindow,
  actionDateLabel,
}: {
  rows: KeywordAnalysisRow[];
  reportWindow: CampaignAnalysisView["reportWindow"];
  actionDateLabel: string | null;
}) {
  if (rows.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-surface px-4 py-5 text-[12px] text-muted-foreground">
        Importe o CSV de palavras-chave e clique em Gerar relatório para cruzar
        investimento, cliques e ações no site.
      </section>
    );
  }

  const hasReview = rows.some((row) => row.situation === "review");

  return (
    <section className="rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
        <h3 className="text-[12px] font-medium text-foreground">
          Palavras com ações no site
        </h3>
        <span className="text-[11px] text-muted">
          Associação por texto da UTM
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-[12px]">
          <thead className="border-b border-border-subtle text-[11px] text-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">Palavra-chave / UTM</th>
              <th className="px-3 py-2.5 font-medium">Cliques Ads</th>
              <th className="px-3 py-2.5 font-medium">Custo Ads</th>
              <th className="px-3 py-2.5 font-medium">Ações no site</th>
              <th className="px-4 py-2.5 font-medium">Associação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {rows.map((row) => (
              <tr key={row.keyword}>
                <td className="px-4 py-2.5 font-medium text-foreground">
                  {row.keyword}
                </td>
                <td className="px-3 py-2.5 font-mono text-[11.5px] tabular-nums text-muted-foreground">
                  {formatNumber(row.adClicks)}
                </td>
                <td className="px-3 py-2.5 font-mono text-[11.5px] tabular-nums text-muted-foreground">
                  {formatCurrencyDetailed(row.spend)}
                </td>
                <td className="px-3 py-2.5 font-mono text-[11.5px] tabular-nums text-foreground">
                  {row.siteActions === null
                    ? "—"
                    : formatNumber(row.siteActions)}
                </td>
                <td className="px-4 py-2.5 text-[11.5px] text-muted-foreground">
                  {row.situationLabel}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-1 border-t border-border-subtle px-4 py-2.5 text-[11px] text-muted">
        <p>
          Custos e cliques:{" "}
          {reportWindow
            ? formatRangeLabel(reportWindow.from, reportWindow.to)
            : "—"}
          {" · "}Ações exibidas: {actionDateLabel ?? "—"}.
        </p>
        {hasReview ? (
          <p>
            Valide IDs, datas de origem e persistência da UTM antes de calcular
            custo por contato.
          </p>
        ) : null}
      </div>
    </section>
  );
}

function ContactsTab({
  contacts,
  expandedId,
  onToggle,
}: {
  contacts: ContactActionRow[];
  expandedId: string | null;
  onToggle: (id: string) => void;
}) {
  if (contacts.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-surface px-4 py-5 text-[12px] text-muted-foreground">
        Nenhuma ação de contato atribuída à campanha no período selecionado.
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-border bg-surface">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
        <h3 className="text-[12px] font-medium text-foreground">
          Registros de contato
        </h3>
        <span className="text-[11px] text-muted">
          {contacts.length} ações · resultado comercial pendente
        </span>
      </div>

      <ul className="divide-y divide-border-subtle">
        {contacts.map((contact) => {
          const open = expandedId === contact.id;
          const isForm = contact.kind === "form";
          return (
            <li key={contact.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <p className="w-24 shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                  {formatContactWhen(contact.at)}
                </p>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-foreground">
                    {contactChannelLabel(contact)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {contact.actionPlace ?? "Local não informado"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggle(contact.id)}
                  className="text-[11.5px] text-muted-foreground transition hover:text-foreground"
                >
                  {open
                    ? "Fechar"
                    : isForm
                      ? "Validar envio"
                      : "Ver origem"}
                </button>
              </div>
              {open ? (
                <div className="mt-3 sm:ml-[6.75rem]">
                  <FractalLeadNotificationCard
                    eyebrow="Fractal · Origem do lead"
                    notification={buildCommercialLeadNotification({
                      kind: contact.kind,
                      params: Object.fromEntries(contact.attribution),
                      properties: {
                        ...(contact.contextProperties ?? {}),
                        ...(contact.product
                          ? { produto: contact.product }
                          : {}),
                        ...(contact.actionPlace
                          ? { local: contact.actionPlace }
                          : {}),
                      },
                      visitorId: contact.visitorId,
                      deviceType: contact.deviceType,
                    })}
                  />
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Página:{" "}
                    <span className="font-mono text-foreground">{contact.path}</span>
                  </p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p className="border-t border-border-subtle px-4 py-2.5 text-[11px] text-muted">
        Ações associadas a identificadores distintos de visitas não confirmam
        leads qualificados por si só.
      </p>
    </section>
  );
}

function DataTab({
  view,
  alignPeriodHref,
}: {
  view: CampaignAnalysisView;
  alignPeriodHref: string | null;
}) {
  const ads = view.sourceComparison.googleAds;
  const site = view.sourceComparison.site;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-border bg-surface">
          <div className="border-b border-border-subtle px-4 py-2.5">
            <h3 className="text-[12px] font-medium text-foreground">
              Google Ads · relatórios recebidos
            </h3>
          </div>
          {ads ? (
            <dl className="divide-y divide-border-subtle text-[12px]">
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">Período</dt>
                <dd className="text-foreground">{ads.periodLabel}</dd>
              </div>
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">
                  Investimento da campanha
                </dt>
                <dd className="font-mono tabular-nums text-foreground">
                  {ads.spend}
                </dd>
              </div>
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">Cliques / impressões</dt>
                <dd className="font-mono tabular-nums text-foreground">
                  {ads.clicks} / {ads.impressions}
                </dd>
              </div>
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">CTR</dt>
                <dd className="font-mono tabular-nums text-foreground">
                  {ads.ctr}
                </dd>
              </div>
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">
                  Conversões no relatório
                </dt>
                <dd className="font-mono tabular-nums text-foreground">
                  {ads.conversions}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="px-4 py-4 text-[12px] text-muted-foreground">
              Nenhum relatório importado.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-border bg-surface">
          <div className="border-b border-border-subtle px-4 py-2.5">
            <h3 className="text-[12px] font-medium text-foreground">
              Site · rastreador próprio
            </h3>
          </div>
          {site ? (
            <dl className="divide-y divide-border-subtle text-[12px]">
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">Período exibido</dt>
                <dd className="text-foreground">{site.periodLabel}</dd>
              </div>
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">Visitas</dt>
                <dd className="font-mono tabular-nums text-foreground">
                  {site.visits}
                </dd>
              </div>
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">Ações de contato</dt>
                <dd className="font-mono tabular-nums text-foreground">
                  {site.contactActions}
                </dd>
              </div>
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">Datas das ações</dt>
                <dd className="text-foreground">{site.actionDates}</dd>
              </div>
              <div className="flex justify-between gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">
                  Data do clique de origem
                </dt>
                <dd className="text-foreground">{site.clickDate}</dd>
              </div>
            </dl>
          ) : null}
        </section>
      </div>

      {!view.periodAligned && alignPeriodHref ? (
        <div>
          <a
            href={alignPeriodHref}
            className="inline-flex rounded-lg border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-foreground transition hover:bg-surface-elevated"
          >
            Usar período do relatório
          </a>
        </div>
      ) : null}

      <section className="rounded-xl border border-border bg-surface">
        <div className="border-b border-border-subtle px-4 py-2.5">
          <h3 className="text-[12px] font-medium text-foreground">
            Validações antes de comparar
          </h3>
        </div>
        {view.validations.length === 0 ? (
          <p className="px-4 py-4 text-[12px] text-muted-foreground">
            Nenhuma divergência encontrada neste recorte.
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {view.validations.map((item) => (
              <li key={item.id} className="px-4 py-3">
                <p className="text-[13px] font-medium text-foreground">
                  {item.title}
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {item.detail}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {view.imports.length > 0 ? (
        <section className="rounded-xl border border-border bg-surface">
          <div className="border-b border-border-subtle px-4 py-2.5">
            <h3 className="text-[12px] font-medium text-foreground">
              Arquivos recebidos
            </h3>
          </div>
          <ul className="divide-y divide-border-subtle text-[12px]">
            {view.imports.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5"
              >
                <span className="font-medium text-foreground">
                  {item.fileName}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {REPORT_TYPE_LABEL[item.reportType] ?? item.reportType} ·{" "}
                  {item.periodLabel}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}