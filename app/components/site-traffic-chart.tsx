import {
  shortChartAxisLabel,
  shouldShowChartAxisLabel,
} from "@/lib/chart-axis";
import { formatNumber } from "@/lib/format";
import type { SiteTrafficPoint } from "@/lib/tracking-analytics-shared";

const WIDTH = 1000;
const HEIGHT = 180;
const PAD_X = 36;
const PAD_TOP = 18;
const LABEL_AREA = 24;

function plotHeight() {
  return HEIGHT - PAD_TOP - LABEL_AREA;
}

function xAt(index: number, count: number) {
  if (count <= 1) return WIDTH / 2;
  return PAD_X + (index / (count - 1)) * (WIDTH - PAD_X * 2);
}

function yAt(value: number, min: number, max: number) {
  const range = max - min || 1;
  const norm = (value - min) / range;
  return PAD_TOP + (1 - norm) * plotHeight();
}

function buildPath(values: number[]) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);

  return values
    .map((value, index) => {
      const x = xAt(index, values.length);
      const y = yAt(value, min, max);
      return `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

function lastPointCoords(values: number[]) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const index = values.length - 1;
  return {
    x: xAt(index, values.length),
    y: yAt(values[index] ?? 0, min, max),
  };
}

export function SiteTrafficChart({
  points,
  title = "Evolução diária",
  periodLabel,
}: {
  points: SiteTrafficPoint[];
  title?: string;
  periodLabel?: string;
}) {
  if (points.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-surface px-4 py-5 text-[12px] text-muted-foreground">
        Sem dados no período.
      </section>
    );
  }

  const visitorValues = points.map((point) => point.visitors);
  const pageviewValues = points.map((point) => point.pageviews);
  const eventValues = points.map((point) => point.events);

  const visitorPath = buildPath(visitorValues);
  const pageviewPath = buildPath(pageviewValues);
  const eventPath = buildPath(eventValues);

  const singlePoint = points.length === 1;
  const visitorDot = singlePoint ? lastPointCoords(visitorValues) : null;
  const pageviewDot = singlePoint ? lastPointCoords(pageviewValues) : null;
  const eventDot = singlePoint ? lastPointCoords(eventValues) : null;

  const last = points[points.length - 1]!;
  const gridY = [0, 0.25, 0.5, 0.75, 1].map(
    (ratio) => PAD_TOP + ratio * plotHeight(),
  );

  return (
    <section className="rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border-subtle pb-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="text-[12px] font-medium text-foreground">{title}</h2>
          {periodLabel ? (
            <span className="font-mono text-[11px] text-muted">
              {periodLabel}
            </span>
          ) : null}
        </div>

        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground"
          aria-label="Legenda do gráfico"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 rounded-full bg-foreground" />
            Visitantes
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 rounded-full bg-accent" />
            Visualizações
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3.5 border-t-2 border-dashed border-positive" />
            Eventos
          </span>
        </div>
      </div>

      <div className="mt-3 w-full">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="block h-auto w-full text-muted"
          role="img"
          aria-label={`Gráfico de visitantes, visualizações e eventos${periodLabel ? ` (${periodLabel})` : ""}`}
          preserveAspectRatio="xMidYMid meet"
        >
          {gridY.map((y, index) => (
            <line
              key={index}
              x1={PAD_X}
              x2={WIDTH - PAD_X}
              y1={y}
              y2={y}
              className="stroke-border-subtle"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {!singlePoint ? (
            <>
              <path
                d={visitorPath}
                fill="none"
                className="stroke-foreground"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={pageviewPath}
                fill="none"
                className="stroke-accent"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={eventPath}
                fill="none"
                className="stroke-positive"
                strokeWidth={2}
                strokeDasharray="6 4"
                vectorEffect="non-scaling-stroke"
              />
            </>
          ) : (
            <>
              {visitorDot ? (
                <circle
                  cx={visitorDot.x}
                  cy={visitorDot.y}
                  r={4.5}
                  className="fill-foreground"
                />
              ) : null}
              {pageviewDot ? (
                <circle
                  cx={pageviewDot.x}
                  cy={pageviewDot.y}
                  r={4.5}
                  className="fill-accent"
                />
              ) : null}
              {eventDot ? (
                <circle
                  cx={eventDot.x}
                  cy={eventDot.y}
                  r={4.5}
                  className="fill-positive"
                />
              ) : null}
            </>
          )}

          {points.map((point, index) => {
            if (!shouldShowChartAxisLabel(index, points.length)) return null;
            return (
              <text
                key={`${point.label}-${index}`}
                x={xAt(index, points.length)}
                y={HEIGHT - 6}
                textAnchor="middle"
                fill="currentColor"
                fontSize={8}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {shortChartAxisLabel(point.label)}
              </text>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5 font-mono text-[10.5px] text-muted">
        <span>
          Último ({last.label}): {formatNumber(last.visitors)} visitantes ·{" "}
          {formatNumber(last.pageviews)} visualizações ·{" "}
          {formatNumber(last.events)} eventos
        </span>
        <span>Linhas normalizadas por série</span>
      </div>
    </section>
  );
}
