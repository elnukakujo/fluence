import { getAvailableLanguages } from "@/api/language";
import { listResume, type ResumeEntry } from "@/api/review";
import type Language from "@/interface/containers/Language";

const cache = new Map<string, { at: number; entry: Promise<ResumeEntry | null> }>();
/** Entries on one page share one request (a burst of mounts), but never an old answer: after a few seconds the next mount asks again. */
const FRESH_MS = 3000;

/** The language's one pending review, or null. A failing list reads as nothing pending: the normal buttons stay and the server still refuses a clash. */
export function pendingOf(languageId: string): Promise<ResumeEntry | null> {
    const hit = cache.get(languageId);
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.entry;
    const entry = listResume(languageId).then((l) => l[0] ?? null).catch(() => null);
    cache.set(languageId, { at: Date.now(), entry });
    return entry;
}

const langs = new Map<string, { at: number; list: Promise<Language[]> }>();
/** The learner's languages, one request for the top bar and the Home card asking together (same freshness as the entries). */
export function languagesOf(userId: string): Promise<Language[]> {
    const hit = langs.get(userId);
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.list;
    const list = getAvailableLanguages(userId).catch(() => []) as Promise<Language[]>;
    langs.set(userId, { at: Date.now(), list });
    return list;
}

const listeners = new Set<(languageId?: string) => void>();
/** Entries hear when the pending review of a language changed (a restart on one of them), and ask again. */
export const onPendingChange = (fn: (languageId?: string) => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** After a restart, or in a test: forget the shared answer, and tell the entries. */
export function forgetPending(languageId?: string) {
    if (languageId) cache.delete(languageId); else { cache.clear(); langs.clear(); }
    listeners.forEach((fn) => fn(languageId));
}
