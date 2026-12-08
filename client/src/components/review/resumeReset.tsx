"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { RotateCcw } from "lucide-react";
import { deleteResume, listResume, scopeKeyOf, type ResumeEntry, type ScopeParams } from "@/api/review";
import ConfirmDialog from "@/components/ui/dialogs/confirmDialog";

const cache = new Map<string, { at: number; list: Promise<ResumeEntry[]> }>();
/** Entries on one page share one request (a burst of mounts), but never an old answer: after a few seconds the next mount asks again. */
const FRESH_MS = 3000;
function pending(languageId: string): Promise<ResumeEntry[]> {
    const hit = cache.get(languageId);
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.list;
    const list = listResume(languageId).catch(() => []);       // no list, no arrow: the entry itself still works
    cache.set(languageId, { at: Date.now(), list });
    return list;
}

/** Beside an entry that starts or resumes a review (RC-29): while that scope has a pending session it says "Resume 3 / 12" and offers an icon-only
 *  restart arrow. The arrow asks first, since starting over discards the progress on every device. Renders nothing when nothing is pending or for `free`. */
export default function ResumeReset({ languageId, scope, className = "" }: { languageId: string; scope: ScopeParams; className?: string }) {
    const t = useTranslations("languages");
    const key = scopeKeyOf(scope);
    const [entry, setEntry] = useState<ResumeEntry | null>(null);
    const [asking, setAsking] = useState(false);
    useEffect(() => {
        let live = true;
        if (key) pending(languageId).then((list) => { if (live) setEntry(list.find((e) => e.scope_key === key) ?? null); });
        return () => { live = false; };
    }, [languageId, key]);
    if (!key || !entry) return null;
    const startOver = async () => {
        setAsking(false);
        try { await deleteResume(languageId, key); cache.delete(languageId); setEntry(null); } catch { /* the entry stays: nothing was discarded */ }
    };
    return (
        <span className={`inline-flex items-center gap-2 ${className}`}>
            <span className="text-sm text-muted whitespace-nowrap">{t("typeResume", { done: entry.done, total: entry.total })}</span>
            <button type="button" className="btn btn-secondary above-link !p-2 min-h-11 min-w-11 inline-flex items-center justify-center" aria-label={t("startOver")} title={t("startOver")} onClick={() => setAsking(true)}>
                <RotateCcw size={18} aria-hidden />
            </button>
            {asking && <ConfirmDialog danger title={t("startOverTitle")} message={t("startOverMessage")} confirmLabel={t("startOver")} onConfirm={startOver} onCancel={() => setAsking(false)} />}
        </span>
    );
}

/** Test hook: forget the shared answers. */
export const forgetPending = () => cache.clear();
