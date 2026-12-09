import assert from "node:assert/strict";
import { test } from "node:test";
import { campaignsMatch } from "@/lib/campaign-analysis/campaign-match";
import { formatExpiresIn, IMPORT_TTL_MS } from "@/lib/campaign-analysis/import-storage";

test("campaignsMatch relaciona nome Ads com utm_campaign", () => {
  assert.equal(
    campaignsMatch(
      "PESQ | Linha Estudantil | Leads",
      "linha_estudantil_2027",
    ),
    true,
  );
  assert.equal(campaignsMatch("PESQ | Linha Estudantil", "linha estudantil"), true);
  assert.equal(campaignsMatch("Marca X", "concorrente Y"), false);
});

test("expiração após 24 horas", () => {
  const now = Date.parse("2026-12-09T12:00:00.000Z");
  const expiresAt = new Date(now + IMPORT_TTL_MS).toISOString();
  assert.equal(formatExpiresIn(expiresAt, now), "24h 0min restantes");
  assert.equal(
    formatExpiresIn(expiresAt, now + IMPORT_TTL_MS + 1),
    "Expirado",
  );
});