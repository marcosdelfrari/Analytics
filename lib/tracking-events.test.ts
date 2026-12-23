import assert from "node:assert/strict";
import { test } from "node:test";
import {
  countDistinctSiteConversionVisitors,
  countDistinctVisitorsForEventHits,
} from "@/lib/tracking-events";

test("conversão: um visitante com dois cliques conta uma vez", () => {
  const hits = [
    {
      id: "h1",
      kind: "event",
      name: "contato",
      visitorId: "visitor-a",
    },
    {
      id: "h2",
      kind: "event",
      name: "contato",
      visitorId: "visitor-a",
    },
    {
      id: "h3",
      kind: "event",
      name: "scroll",
      visitorId: "visitor-a",
    },
  ];

  assert.equal(countDistinctSiteConversionVisitors(hits), 1);
  assert.equal(countDistinctVisitorsForEventHits(hits.slice(0, 2)), 1);
});

test("conversão: visitantes distintos somam corretamente", () => {
  const hits = [
    { id: "h1", kind: "event", name: "contato", visitorId: "v1" },
    { id: "h2", kind: "event", name: "contato", visitorId: "v2" },
    { id: "h3", kind: "event", name: "lead", visitorId: "v1" },
  ];

  assert.equal(countDistinctSiteConversionVisitors(hits), 2);
});