import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildVisitorJourneys,
  type JourneyHitInput,
} from "@/lib/visitor-journey";

test("histórico de evento: só sessões com o evento âncora", () => {
  const hits: JourneyHitInput[] = [
    {
      id: "pv1",
      at: "2026-12-01T10:00:00.000Z",
      kind: "pageview",
      name: "pageview",
      path: "/estudantil",
      visitorId: "v1",
      params: [],
      properties: [],
    },
    {
      id: "c1",
      at: "2026-12-01T10:01:00.000Z",
      kind: "event",
      name: "contato",
      path: "/estudantil",
      visitorId: "v1",
      params: [],
      properties: [["botao", "whatsapp-card"]],
    },
    {
      id: "pv2",
      at: "2026-12-02T10:00:00.000Z",
      kind: "pageview",
      name: "pageview",
      path: "/estudantil",
      visitorId: "v1",
      params: [],
      properties: [],
    },
  ];

  const all = buildVisitorJourneys(hits);
  const anchored = buildVisitorJourneys(hits, { anchorEventName: "contato" });

  assert.ok(all.length >= anchored.length);
  assert.equal(anchored.length, 1);
  assert.ok(anchored[0]!.steps.some((s) => s.title.includes("WhatsApp")));
});