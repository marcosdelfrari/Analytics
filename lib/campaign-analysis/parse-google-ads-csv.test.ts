import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { buildImportDedupeKey } from "@/lib/campaign-analysis/import-storage";
import { parseGoogleAdsCsv } from "@/lib/campaign-analysis/parse-google-ads-csv";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, "..", "..", "relatorios");

function fixture(name: string) {
  return readFileSync(join(fixtures, name), "utf8");
}

test("identifica relatório de campanha", () => {
  const parsed = parseGoogleAdsCsv(
    "campanha.csv",
    fixture("Relatório de campanha (2).csv"),
  );
  assert.equal(parsed.reportType, "campaign");
  assert.ok(parsed.periodFrom);
  assert.ok(parsed.periodTo);
  assert.ok(parsed.totals.spend > 1000);
  assert.equal(parsed.totals.conversions, 32);
});

test("identifica relatório de anúncios (Título 1)", () => {
  const parsed = parseGoogleAdsCsv(
    "ads.csv",
    fixture("Relatório de anúncios (6).csv"),
  );
  assert.equal(parsed.reportType, "ad");
  assert.ok(parsed.rows.some((row) => row.adTitle?.includes("Formatura")));
  assert.equal(parsed.totals.clicks, 312);
});

test("identifica relatório de palavras-chave", () => {
  const parsed = parseGoogleAdsCsv(
    "kw.csv",
    fixture("Relatório de palavras-chave da rede de pesquisa (8).csv"),
  );
  assert.equal(parsed.reportType, "keyword");
  assert.ok(parsed.rows.length > 10);
  assert.ok(parsed.rows.some((row) => row.matchType?.includes("ampla")));
});

test("identifica relatório de locais", () => {
  const parsed = parseGoogleAdsCsv(
    "loc.csv",
    fixture("Relatório de locais (1).csv"),
  );
  assert.equal(parsed.reportType, "location");
  assert.ok(parsed.rows.some((row) => row.location?.includes("Belo Horizonte")));
});

test("parse monetário brasileiro", () => {
  const parsed = parseGoogleAdsCsv(
    "money.csv",
    "Relatório\n15 de novembro de 2026 - 9 de dezembro de 2026\nCampanha,Custo,Cliques\nTeste,\"1.011,59\",10\n",
  );
  assert.equal(parsed.rows[0]?.spend, 1011.59);
});

test("dedupe key por empresa e tipo", () => {
  const a = buildImportDedupeKey({
    companyId: "org-1",
    reportType: "campaign",
    periodFrom: "2026-11-15",
    periodTo: "2026-12-09",
    campaignName: "PESQ",
  });
  const b = buildImportDedupeKey({
    companyId: "org-2",
    reportType: "campaign",
    periodFrom: "2026-11-15",
    periodTo: "2026-12-09",
    campaignName: "PESQ",
  });
  assert.notEqual(a, b);
});