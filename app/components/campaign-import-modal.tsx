"use client";

import { useCallback, useMemo, useState, useTransition, type ReactNode } from "react";
import { parseGoogleAdsCsv } from "@/lib/campaign-analysis/parse-google-ads-csv";
import { readCsvText } from "@/lib/campaign-analysis/read-csv-text";
import {
  batchHasBlockingErrors,
  validateImportBatch,
} from "@/lib/campaign-analysis/validate-import";
import type { ImportValidationRow, ParsedGoogleAdsImport } from "@/lib/campaign-analysis/types";
import type { GoogleAdsReportType } from "@/lib/campaign-analysis/types";

export function CampaignImportModal({
  open,
  companyId,
  existing,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  companyId: string;
  existing: Array<{
    reportType: GoogleAdsReportType;
    periodFrom: string | null;
    periodTo: string | null;
    campaignName: string;
  }>;
  busy: boolean;
  onClose: () => void;
  onConfirm: (
    files: Array<{ fileName: string; parsed: ParsedGoogleAdsImport }>,
  ) => Promise<void>;
}) {
  const [staged, setStaged] = useState<File[]>([]);
  const [validation, setValidation] = useState<ImportValidationRow[] | null>(
    null,
  );
  const [parsedBatch, setParsedBatch] = useState<
    Array<{ fileName: string; parsed: ParsedGoogleAdsImport }>
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [validating, startValidate] = useTransition();

  const reset = useCallback(() => {
    setStaged([]);
    setValidation(null);
    setParsedBatch([]);
    setError(null);
  }, []);

  const handleClose = () => {
    if (busy || validating) return;
    reset();
    onClose();
  };

  const onFiles = (list: FileList | null) => {
    if (!list) return;
    setStaged((prev) => [...prev, ...Array.from(list)]);
    setValidation(null);
    setParsedBatch([]);
    setError(null);
  };

  const runValidation = () => {
    if (staged.length === 0) {
      setError("Selecione ao menos um arquivo CSV.");
      return;
    }
    startValidate(async () => {
      try {
        const parsed = await Promise.all(
          staged.map(async (file) => {
            const raw = await readCsvText(file);
            return {
              fileName: file.name,
              parsed: parseGoogleAdsCsv(file.name, raw),
            };
          }),
        );
        const rows = validateImportBatch({
          companyId,
          items: parsed,
          existing,
        });
        setParsedBatch(parsed);
        setValidation(rows);
        if (batchHasBlockingErrors(rows)) {
          setError("Corrija os arquivos com erro antes de importar.");
        } else {
          setError(null);
        }
      } catch {
        setError("Não foi possível ler um dos arquivos.");
      }
    });
  };

  const canImport = useMemo(
    () =>
      validation &&
      !batchHasBlockingErrors(validation) &&
      parsedBatch.length > 0,
    [parsedBatch.length, validation],
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center">
      <div
        className="w-full max-w-2xl rounded-xl border border-border bg-surface p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id="import-title"
            className="text-[15px] font-semibold text-foreground"
          >
            Importar dados do Google Ads
          </h2>
          <button
            type="button"
            disabled={busy || validating}
            onClick={handleClose}
            className="text-[12px] text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            Fechar
          </button>
        </div>

        <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
          Envie campanha, anúncios, palavras-chave e locais. Os arquivos são
          processados só neste navegador e expiram em 24 horas.
        </p>

        <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background px-4 py-8 text-center hover:border-foreground/30">
          <span className="text-[13px] font-medium text-foreground">
            Arraste CSVs ou clique para selecionar
          </span>
          <span className="mt-1 text-[11px] text-muted-foreground">
            Múltiplos arquivos · detecção automática do tipo
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            multiple
            className="sr-only"
            disabled={busy || validating}
            onChange={(event) => onFiles(event.target.files)}
          />
        </label>

        {staged.length > 0 ? (
          <ul className="mt-3 space-y-1 text-[11.5px] text-muted-foreground">
            {staged.map((file) => (
              <li key={file.name} className="truncate">
                {file.name}
              </li>
            ))}
          </ul>
        ) : null}

        {validation ? (
          <div className="mt-4 space-y-2">
            {validation.map((row) => (
              <ValidationRow key={row.id} row={row} />
            ))}
          </div>
        ) : null}

        {error ? (
          <p className="mt-3 text-[12px] text-amber-400">{error}</p>
        ) : null}

        <ModalFooter
          busy={busy}
          validating={validating}
          stagedCount={staged.length}
          canImport={Boolean(canImport)}
          onValidate={runValidation}
          onImport={async () => {
            if (!canImport) return;
            await onConfirm(parsedBatch);
            reset();
            onClose();
          }}
          onClearStaged={() => {
            setStaged([]);
            setValidation(null);
            setParsedBatch([]);
          }}
        />
      </div>
    </div>
  );
}

function ValidationRow({ row }: { row: ImportValidationRow }) {
  const statusClass =
    row.status === "ok"
      ? "text-emerald-400"
      : row.status === "warning"
        ? "text-amber-400"
        : "text-red-400";
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-foreground">{row.fileName}</p>
        <span className={`text-[11px] ${statusClass}`}>{row.status}</span>
      </div>
      <p className="mt-0.5 text-[11px] text-muted-foreground">
        {row.reportTypeLabel} · {row.periodLabel} · {row.rowCount} registros
      </p>
      {row.messages.length > 0 ? (
        <ul className="mt-1 list-inside list-disc text-[10.5px] text-muted-foreground">
          {row.messages.map((msg) => (
            <li key={msg}>{msg}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ModalFooter({
  busy,
  validating,
  stagedCount,
  canImport,
  onValidate,
  onImport,
  onClearStaged,
}: {
  busy: boolean;
  validating: boolean;
  stagedCount: number;
  canImport: boolean;
  onValidate: () => void;
  onImport: () => void;
  onClearStaged: () => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
      {stagedCount > 0 ? (
        <button
          type="button"
          className="mr-auto text-[11px] text-muted-foreground hover:text-foreground"
          disabled={busy || validating}
          onClick={onClearStaged}
        >
          Limpar seleção
        </button>
      ) : null}
      <button
        type="button"
        disabled={busy || validating || stagedCount === 0}
        onClick={onValidate}
        className="rounded-lg border border-border px-3 py-1.5 text-[12px] text-foreground hover:bg-surface-elevated disabled:opacity-50"
      >
        {validating ? "Validando…" : "Validar"}
      </button>
      <button
        type="button"
        disabled={busy || !canImport}
        onClick={onImport}
        className="rounded-lg border border-foreground/40 bg-foreground px-3 py-1.5 text-[12px] font-medium text-background disabled:opacity-50"
      >
        {busy ? "Importando…" : "Concluir importação"}
      </button>
    </div>
  );
}