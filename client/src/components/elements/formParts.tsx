import type { ReactNode } from "react";

/** One titled card of an element form: related fields grouped under a heading, in a responsive grid. */
export function FormSection({ title, description, children, columns = 2 }: { title: string; description?: string; children: ReactNode; columns?: 1 | 2 | 3 | 4 }) {
    const grid = columns === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : columns === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : columns === 2 ? "sm:grid-cols-2" : "";
    return (
        <section className="card flex flex-col gap-4">
            <header className="flex flex-col gap-1">
                <h2 className="text-lg font-semibold">{title}</h2>
                {description && <p className="text-sm text-muted">{description}</p>}
            </header>
            <div className={`grid gap-4 ${grid}`.trim()}>{children}</div>
        </section>
    );
}

/** The form column: one readable width, centred, with the same gap between sections in every element form. */
export function FormLayout({ onSubmit, children }: { onSubmit: React.FormEventHandler<HTMLFormElement>; children: ReactNode }) {
    return <form className="flex w-full flex-col gap-6" onSubmit={onSubmit}>{children}</form>;
}

/** The save bar: stays at the bottom of the viewport so the action is never a long scroll away. */
export function FormActions({ note, children, wide = false, testId, aboveNav = false, above }: { note?: ReactNode; /** A panel anchored over the bar (the review's score details): it does not change the bar's height. */ above?: ReactNode; children: ReactNode; testId?: string; /** On a phone, sit above the global bottom navigation instead of covering it. */ aboveNav?: boolean; /** The actions take the whole row (the review's grade buttons). */ wide?: boolean }) {
    return (
        <div data-testid={testId} className={`sticky mb-0 z-[var(--z-bar)] -mx-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:flex-nowrap border-t border-border bg-background/95 px-2 pt-3 backdrop-blur ${aboveNav ? "bottom-[calc(3.5rem+env(safe-area-inset-bottom))] pb-3 md:bottom-0 md:pb-[calc(0.75rem+env(safe-area-inset-bottom))]" : "bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"}`}>
            {above}
            {note && <div className="min-w-0 text-sm text-muted max-sm:basis-full">{note}</div>}   {/* a phone gives the strip its own row: no label is cut */}
            <div className={`flex gap-3 ${wide ? "w-full" : "ml-auto shrink-0"}`}>{children}</div>
        </div>
    );
}

/** Spans the whole grid row (media pickers, selectors). */
export function FullRow({ children }: { children: ReactNode }) {
    return <div className="flex flex-col gap-3 sm:col-span-full">{children}</div>;
}

/** The label style of the element forms (the compact `field-label` stays for the import review). */
export const FORM_LABEL = "text-sm font-medium text-foreground";

/** Optional detail inside a card (the media of an example): closed until opened, with a count so nothing is hidden silently. */
export function Disclosure({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
    return (
        <details className="group rounded-xl border border-border sm:col-span-full">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium text-foreground">
                <span aria-hidden className="transition-transform group-open:rotate-90">›</span>
                {title}{count ? <span className="chip pointer-events-none">{count}</span> : null}
            </summary>
            <div className="px-3 pb-3">{children}</div>
        </details>
    );
}
