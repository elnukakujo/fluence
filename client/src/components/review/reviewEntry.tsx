"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CalendarDays, BookOpen, Info, Loader2, Play, RotateCcw, SlidersHorizontal, Tag, FileText, Layers } from "lucide-react";
import { deleteResume, resumeHref, type ResumeEntry } from "@/api/review";
import { forgetPending, onPendingChange, pendingOf } from "@/lib/review/pending";
import ConfirmDialog from "@/components/ui/dialogs/confirmDialog";

const KIND_ICON = { daily: CalendarDays, lesson: BookOpen, tag: Tag, source: FileText, type: Layers, free: SlidersHorizontal } as const;

/** The button that starts a review, or resumes the language's one pending review (RC-29). Idle (and while the answer loads, or when it fails): the normal link, `children`,
 *  styled `className`. While the language has a pending review, whatever its scope, the link is *replaced* by a split button on one row: "Resume review", a second line naming
 *  what is pending (and `context`, e.g. the language) and its progress "3/19", with an attached icon-only restart arrow (44 px, same height). The arrow asks first, since
 *  starting over discards the progress on every device. `href` of the idle link still resumes by itself: the queue page asks the server.
 *  `groupClassName` goes on both states, `pendingClassName` only on the split button. `hideWhenPending`: render nothing while a review is pending (the other start buttons
 *  of a page that already shows the Resume button once). `withNote`: say under the split button how to get another review. */
export default function ReviewEntry({ languageId, href, children, className = "btn btn-primary", context, hideWhenPending = false, withNote = false, groupClassName = "", pendingClassName = "" }: {
    languageId: string; href: string; children?: React.ReactNode; className?: string; context?: string; hideWhenPending?: boolean; withNote?: boolean; groupClassName?: string; pendingClassName?: string;
}) {
    const t = useTranslations("languages");
    const [entry, setEntry] = useState<ResumeEntry | null>(null);
    const [asking, setAsking] = useState(false);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const idleRef = useRef<HTMLAnchorElement>(null);
    const refocus = useRef(false);
    useEffect(() => {
        let live = true;
        const load = () => pendingOf(languageId).then((e) => { if (live) setEntry(e); });
        load();
        const off = onPendingChange((id) => { if (!id || id === languageId) load(); });
        return () => { live = false; off(); };
    }, [languageId]);
    useEffect(() => { if (!entry && refocus.current) { refocus.current = false; idleRef.current?.focus(); } }, [entry]);   // the restart arrow is gone: keep the keyboard where it was

    if (!entry) return <Link ref={idleRef} href={href} className={`${className} ${groupClassName}`}>{children}</Link>;
    if (hideWhenPending) return null;

    const kind = entry.scope_key.split(":")[0] as keyof typeof KIND_ICON;
    const Icon = KIND_ICON[kind] ?? CalendarDays;
    const [, id = ""] = entry.scope_key.split(":");
    const what = kind === "type" ? t("pendingWhat.type", { type: t(`typeLabel.${id}`) }) : kind === "free" ? t("pendingWhat.free", { count: entry.total })
        : entry.name ? t(`pendingWhat.${kind}Named`, { name: entry.name }) : t(`pendingWhat.${kind}`);
    const where = [context, what].filter(Boolean).join(" · ");
    const label = t("resumeReview");
    const startOver = async () => {
        setAsking(false); setBusy(true); setFailed(false);
        try { await deleteResume(languageId, entry.scope_key); forgetPending(languageId); refocus.current = true; setEntry(null); }
        catch { setFailed(true); }                                  // the entry stays: nothing was discarded
        finally { setBusy(false); }
    };
    const pct = entry.total ? Math.min(100, Math.round((entry.done / entry.total) * 100)) : 0;
    return (
        <span className={`inline-flex max-w-full flex-col gap-1 ${groupClassName} ${pendingClassName}`}>
            <span role="group" aria-label={`${label}: ${where}`} aria-busy={busy} className="relative flex w-full max-w-full items-stretch overflow-hidden rounded-full bg-surface text-foreground after:pointer-events-none after:absolute after:inset-0 after:rounded-full after:border-2 after:border-accent">
                <Link href={resumeHref(languageId, entry.scope_key)} aria-label={t("resumeAria", { label, what: where, done: entry.done, total: entry.total })}
                    className="relative flex min-h-11 min-w-0 flex-1 items-center gap-1.5 py-1 pl-3 pr-2 text-sm font-semibold text-foreground hover:bg-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent">
                    <span aria-hidden className="absolute inset-y-0 left-0 bg-accent-soft transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
                    <Play size={16} aria-hidden className="relative shrink-0 text-accent-text" />
                    {/* two short lines at 44 px: both may wrap rather than be cut (fr and zh differ in length) */}
                    <span className="relative flex min-w-0 flex-1 flex-col leading-tight">
                        <span>{label}</span>
                        <span aria-hidden className="flex items-start gap-1 text-xs font-medium text-muted"><Icon size={13} aria-hidden className="mt-px shrink-0 text-accent-text" /><span className="min-w-0">{where}</span></span>
                    </span>
                    <span aria-hidden className="relative shrink-0 whitespace-nowrap text-[0.8125rem] tabular-nums">{entry.done}/{entry.total}</span>
                </Link>
                <button type="button" disabled={busy} aria-label={`${t("startOver")}: ${where}`} title={t("startOver")} onClick={() => setAsking(true)}
                    className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border-l-2 border-accent hover:bg-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent disabled:opacity-50">
                    {busy ? <Loader2 size={18} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <RotateCcw size={18} aria-hidden />}
                </button>
            </span>
            {failed && <span role="alert" className="text-xs text-danger">{t("startOverFailed")}</span>}
            {withNote && <span className="flex items-start gap-1.5 text-[0.8125rem] leading-snug text-muted"><Info size={16} aria-hidden className="mt-px shrink-0 text-accent-text" />{t("startOverFirst")}</span>}
            {asking && <ConfirmDialog danger title={t("startOverTitle")} message={t("startOverMessage", { what: where, done: entry.done, total: entry.total })} confirmLabel={t("startOver")} onConfirm={startOver} onCancel={() => setAsking(false)} />}
        </span>
    );
}
