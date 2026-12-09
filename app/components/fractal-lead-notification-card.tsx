import type { CommercialLeadNotificationView } from "@/lib/commercial-lead-notification";

export function FractalLeadNotificationCard({
  notification,
  eyebrow = "Fractal · Exemplo de notificação",
  className = "",
}: {
  notification: CommercialLeadNotificationView;
  eyebrow?: string;
  className?: string;
}) {
  return (
    <article
      className={`rounded-xl border border-border bg-surface-elevated/80 px-4 py-3.5 shadow-sm ${className}`}
    >
      <header className="border-b border-border-subtle pb-3">
        <p className="text-[10.5px] font-medium uppercase tracking-wide text-muted">
          {eyebrow}
        </p>
        <h3 className="mt-1 text-[15px] font-semibold tracking-tight text-foreground">
          {notification.headline}
        </h3>
      </header>

      {notification.productInterest ? (
        <div className="mt-3 rounded-lg border border-border-subtle bg-background/60 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
            Produto de interesse
          </p>
          <p className="mt-0.5 text-[14px] font-semibold text-foreground">
            {notification.productInterest}
          </p>
        </div>
      ) : null}

      {notification.fields.length > 0 ? (
        <dl className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {notification.fields.map((field) => (
            <div key={field.label} className="min-w-0">
              <dt className="text-[10.5px] font-medium text-muted-foreground">
                {field.label}
              </dt>
              <dd className="mt-0.5 text-[13px] font-medium leading-snug text-foreground">
                {field.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      <details className="group mt-3.5 rounded-lg border border-border-subtle bg-background/40 px-3 py-2">
        <summary className="cursor-pointer list-none text-[11px] font-medium text-muted-foreground marker:content-none [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Dados técnicos</span>
          <span className="hidden group-open:inline">Ocultar dados técnicos</span>
        </summary>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          {notification.technicalNote}
        </p>
      </details>
    </article>
  );
}