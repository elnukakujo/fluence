"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Loader2, Play, RotateCcw } from "lucide-react";
import { deleteResume, listResume, scopeKeyOf, type ResumeEntry, type ScopeParams } from "@/api/review";
import ConfirmDialog from "@/components/ui/dialogs/confirmDialog";

const cache = new Map<string, { at: number; list: Promise<ResumeEntry[]> }>();
/** Entries on one page share one request (a burst of mounts), but never an old answer: after a few seconds the next mount asks again. */
const FRESH_MS = 3000;
function pending(languageId: string): Promise<ResumeEntry[]> {
    const hit = cache.get(languageId);
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.list;
    const list = listResume(languageId).catch(() => []);       // no list: the normal button stays, and it resumes anyway (the queue page asks the server itself)
    cache.set(languageId, { at: Date.now(), list });
    return list;
}

/** The one button that starts or resumes a review (RC-29). Idle (and while the list loads, or when it fails): the normal link, `children`, styled `className`.
 *  While the scope has a pending session the link is *replaced* by a split button on one row: "Resume review · 3/19" with a progress fill, and an attached
 *  icon-only restart arrow (44 px, same height). The arrow asks first, since starting over discards the progress on every device.
 *  `href` serves both states: the queue page resumes by itself, so an early click on the idle button never starts a second session.
 *  `groupClassName` goes on both states, `pendingClassName` only on the split button. `hideIdle`: render nothing unless a session is pending (the custom picker's banner). `resumeHref`: where "Resume" goes when it differs from `href`. */
export default function ReviewEntry({ languageId, scope, href, resumeHref, children, className = "btn btn-primary", resumeLabel, hideIdle = false, groupClassName = "", pendingClassName = "" }: {
    languageId: string; scope: ScopeParams; href: string; resumeHref?: string; children?: React.ReactNode; className?: string; resumeLabel?: string; hideIdle?: boolean; groupClassName?: string; pendingClassName?: string;
}) {
    const t = useTranslations("languages");
    const key = scopeKeyOf(scope);
    const [entry, setEntry] = useState<ResumeEntry | null>(null);
    const [asking, setAsking] = useState(false);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const idleRef = useRef<HTMLAnchorElement>(null);
    const refocus = useRef(false);
    useEffect(() => {
        let live = true;
        if (key) pending(languageId).then((list) => { if (live) setEntry(list.find((e) => e.scope_key === key) ?? null); });
        return () => { live = false; };
    }, [languageId, key]);
    useEffect(() => { if (!entry && refocus.current) { refocus.current = false; idleRef.current?.focus(); } }, [entry]);   // the restart arrow is gone: keep the keyboard where it was

    if (!entry) return hideIdle ? null : <Link ref={idleRef} href={href} className={`${className} ${groupClassName}`}>{children}</Link>;

    const startOver = async () => {
        setAsking(false); setBusy(true); setFailed(false);
        try { await deleteResume(languageId, key!); cache.delete(languageId); refocus.current = true; setEntry(null); }
        catch { setFailed(true); }                                  // the entry stays: nothing was discarded
        finally { setBusy(false); }
    };
    const pct = entry.total ? Math.min(100, Math.round((entry.done / entry.total) * 100)) : 0;
    const label = resumeLabel ?? t("resumeReview");
    return (
        <span className={`inline-flex max-w-full flex-col gap-1 ${groupClassName} ${pendingClassName}`}>
            <span role="group" aria-label={label} aria-busy={busy} className="relative flex w-full max-w-full items-stretch overflow-hidden rounded-full bg-surface text-foreground after:pointer-events-none after:absolute after:inset-0 after:rounded-full after:border-2 after:border-accent">
                <Link href={resumeHref ?? href} aria-label={t("resumeAria", { label, done: entry.done, total: entry.total })}
                    className="relative flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 py-1 text-sm font-semibold text-foreground hover:bg-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent">
                    {/* the label wraps rather than being cut: fr and zh differ in length */}
                    <span aria-hidden className="absolute inset-y-0 left-0 bg-accent-soft transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
                    <Play size={16} aria-hidden className="relative shrink-0 text-accent" />
                    <span className="relative min-w-0 leading-tight">{label}</span>
                    <span aria-hidden className="relative shrink-0 whitespace-nowrap tabular-nums text-muted">· {entry.done}/{entry.total}</span>
                </Link>
                <button type="button" disabled={busy} aria-label={`${t("startOver")}: ${label}`} title={t("startOver")} onClick={() => setAsking(true)}
                    className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border-l-2 border-accent hover:bg-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent disabled:opacity-50">
                    {busy ? <Loader2 size={18} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <RotateCcw size={18} aria-hidden />}
                </button>
            </span>
            {failed && <span role="alert" className="text-xs text-danger">{t("startOverFailed")}</span>}
            {asking && <ConfirmDialog danger title={t("startOverTitle")} message={t("startOverMessage")} confirmLabel={t("startOver")} onConfirm={startOver} onCancel={() => setAsking(false)} />}
        </span>
    );
}

/** Test hook: forget the shared answers. */
export const forgetPending = () => cache.clear();
