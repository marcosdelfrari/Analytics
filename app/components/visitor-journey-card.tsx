import type { VisitorJourneyView } from "@/lib/visitor-journey";

function VisitorAvatar() {
  return (
    <span
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface-elevated text-muted-foreground"
      aria-hidden
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5">
        <circle cx="12" cy="9" r="3.5" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M6 19c0-3 2.7-5 6-5s6 2 6 5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function VisitorJourneyCard({
  journey,
}: {
  journey: VisitorJourneyView;
}) {
  return (
    <article className="rounded-lg border border-border/80 bg-surface-elevated/40 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <VisitorAvatar />
          <div className="min-w-0">
            <h3 className="text-[11.5px] font-medium tracking-tight text-foreground">
              Visitante {journey.visitorLabel}
            </h3>
            <p className="mt-px text-[10px] leading-snug text-muted-foreground">
              {journey.sourceLine}
            </p>
          </div>
        </div>
        {journey.commercialIntent ? (
          <span className="shrink-0 rounded-full border border-positive/30 bg-positive/8 px-1.5 py-px text-[9px] font-medium text-positive">
            Intenção comercial
          </span>
        ) : null}
      </div>

      <ol className="relative mt-2.5 space-y-0 pl-0">
        {journey.steps.map((step, index) => {
          const last = index === journey.steps.length - 1;
          return (
            <li key={step.id} className="relative flex gap-2 pb-2.5 last:pb-0">
              {!last ? (
                <span
                  className="absolute left-[9px] top-5 bottom-0 w-px bg-border/80"
                  aria-hidden
                />
              ) : null}
              <span
                className={`relative z-[1] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border text-[9px] font-medium tabular-nums ${
                  last && journey.commercialIntent
                    ? "border-positive/35 bg-positive/12 text-positive"
                    : "border-border bg-background text-muted-foreground"
                }`}
              >
                {index + 1}
              </span>
              <div className="min-w-0 flex-1 pt-px">
                <p className="text-[11px] font-medium leading-snug text-foreground/95">
                  {step.title}
                </p>
                {step.detail ? (
                  <p className="mt-px text-[10px] leading-snug text-muted-foreground">
                    {step.detail}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      {journey.illustrative ? (
        <p className="mt-2 border-t border-border-subtle pt-2 text-center text-[9.5px] text-muted">
          Exemplo ilustrativo de uma jornada, não registro real
        </p>
      ) : null}
    </article>
  );
}