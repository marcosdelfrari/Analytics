import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AppShellMain } from "@/app/components/app-shell";
import { RastreamentoLoadingFallback } from "@/app/components/loading-fallbacks";
import {
  TrackerLogPanel,
  type TrackerLogHitRow,
} from "@/app/components/tracker-log-panel";
import { isSystemAdminAccount } from "@/lib/access-roles";
import { authEnabled } from "@/lib/auth-config";
import { getActiveCompanyIdForSession, getSession } from "@/lib/auth";
import { localDateKey, parseReportPeriod, trackingWindowFor } from "@/lib/report-period";
import { orderedParamEntries } from "@/lib/tracking-attribution";
import {
  ensureTrackingSite,
  jsonStringEntries,
  listTrackerLogHits,
} from "@/lib/tracking";

function serializeHits(
  hits: Awaited<ReturnType<typeof listTrackerLogHits>>["hits"],
): TrackerLogHitRow[] {
  return hits.map((hit) => ({
    id: hit.id,
    at: hit.createdAt.toISOString(),
    kind: hit.kind,
    name: hit.name,
    path: hit.path,
    url: hit.url,
    referrer: hit.referrer,
    visitorId: hit.visitorId,
    browser: hit.browser,
    os: hit.os,
    deviceType: hit.deviceType,
    params: orderedParamEntries(hit.params),
    properties: jsonStringEntries(hit.properties).map(
      ([key, value]) => [key, value] as [string, string],
    ),
  }));
}

async function TrackerLogPageContent({
  searchParams,
}: {
  searchParams: Promise<{ dias?: string; de?: string; ate?: string }>;
}) {
  await connection();
  const { dias, de, ate } = await searchParams;
  const period = parseReportPeriod(
    de && ate ? { de, ate } : { dias: dias ?? "7" },
    localDateKey(),
  );
  const window = trackingWindowFor(period);
  let planActive = true;

  if (authEnabled) {
    const session = await getSession();
    if (!session) redirect("/login");
    if (!isSystemAdminAccount(session.role) && session.role !== "client") {
      redirect("/login");
    }
    if (session.role === "client" && !session.isProprietario) {
      redirect("/dashboard");
    }
    planActive = isSystemAdminAccount(session.role) || session.planActive;

    const companyId = await getActiveCompanyIdForSession(session);
    if (!companyId) {
      redirect(
        isSystemAdminAccount(session.role) ? "/dashboard" : "/login?erro=sem-acesso",
      );
    }

    const site = await ensureTrackingSite(companyId);
    const { total, hits, limit } = await listTrackerLogHits(site.id, window);

    return (
      <AppShellMain
        title="Log do tracker"
        subtitle="Últimos registros brutos recebidos pelo script"
        planActive={planActive}
        headerActions={
          <Link
            href="/rastreamento"
            className="rounded-lg border border-border bg-background px-3 py-1.5 text-[11px] font-medium text-foreground transition hover:bg-surface-elevated"
          >
            Script e pixel →
          </Link>
        }
      >
        <TrackerLogPanel
          period={period}
          window={window}
          total={total}
          limit={limit}
          hits={serializeHits(hits)}
        />
      </AppShellMain>
    );
  }

  return (
    <AppShellMain
      title="Log do tracker"
      subtitle="Registros brutos coletados pelo script no site"
      planActive={planActive}
    >
      <p className="text-[12px] text-muted">
        Entre com uma conta para ver o log de coleta.
      </p>
    </AppShellMain>
  );
}

export default function TrackerLogPage({
  searchParams,
}: {
  searchParams: Promise<{ dias?: string; de?: string; ate?: string }>;
}) {
  return (
    <Suspense fallback={<RastreamentoLoadingFallback />}>
      <TrackerLogPageContent searchParams={searchParams} />
    </Suspense>
  );
}