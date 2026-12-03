import type { FractalValueHighlightCard } from "@/lib/fractal-value-highlights";

function HighlightCard({ card }: { card: FractalValueHighlightCard }) {
  const monoTitle = card.id === "page" || card.id === "campaign";

  return (
    <article className="relative overflow-hidden rounded-xl border border-border bg-surface-elevated px-4 py-3.5 shadow-sm ring-1 ring-foreground/[0.06]">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-foreground/25 via-foreground/10 to-transparent"
        aria-hidden
      />
      <p className="text-[10.5px] font-medium uppercase tracking-wide text-muted">
        {card.eyebrow}
      </p>
      <p
        className={`mt-1.5 line-clamp-2 text-[14px] font-semibold leading-snug text-foreground ${
          monoTitle ? "font-mono text-[13px]" : ""
        }`}
        title={card.title}
      >
        {card.title}
      </p>
      <p className="mt-2 font-mono text-[11.5px] tabular-nums text-foreground/90">
        {card.metric}
      </p>
      {card.detail ? (
        <p className="mt-1 text-[11px] text-muted-foreground">{card.detail}</p>
      ) : null}
    </article>
  );
}

export function FractalValueHighlights({
  cards,
}: {
  cards: FractalValueHighlightCard[];
}) {
  if (cards.length === 0) return null;

  return (
    <section aria-labelledby="fractal-value-highlights-heading">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="fractal-value-highlights-heading"
          className="text-[12px] font-medium text-foreground"
        >
          O que mais performou
        </h2>
        <p className="text-[11px] text-muted-foreground">
          Campanha, canal e página com melhor resultado no período
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((card) => (
          <HighlightCard key={card.id} card={card} />
        ))}
      </div>
    </section>
  );
}