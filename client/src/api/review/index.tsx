import { redirect } from "next/navigation";
import { apiFetch } from "../apiFetch";
import type Vocabulary from "@/interface/features/Vocabulary";
import type Grammar from "@/interface/features/Grammar";
import type Calligraphy from "@/interface/features/Calligraphy";
import type Exercise from "@/interface/features/Exercise";

/** Extra help for a card that keeps slipping (computed by the server from the user's history). */
export type Leech = {
  lapses: number;
  correct_in_row?: number;      // answers right in a row; the card leaves the leech list at `STUDY.leech.leaveCorrectInRow`
  parts: { character: string; phonetic?: string | null; meaning?: string | null }[];
  confusable: { word: string; translation: string } | null;
};

export type ReviewCard = (Vocabulary | Grammar | Calligraphy | Exercise) & {
  kind?: string; lesson_title?: string; spare?: boolean; est_seconds?: number; section?: "voc" | "gram" | "ex" | "call" | null; leech?: Leech; note?: string | null;
};

/** Saves the user's own memory trick on a card (empty clears it). */
export async function saveCardNote(elementId: string, note: string): Promise<void> {
  await apiFetch(`/api/review/note/${elementId}`, { method: "PUT", body: { note }, errorMessage: "Failed to save the note" });
}

/** What a review queue is drawn from (server `Scope`): the daily goal, or everything in a lesson / tag / source / type, or exactly the given ids. */
export type ScopeParams =
  | { scope: "daily" }
  | { scope: "lesson"; lesson_id: string }
  | { scope: "tag"; tag_id: string }
  | { scope: "source"; source_id: string }
  | { scope: "type"; type: string }
  | { scope: "free"; ids: string[] };

function scopeQuery(p: ScopeParams): URLSearchParams {
  const q = new URLSearchParams({ scope: p.scope });
  if (p.scope === "lesson") q.set("lesson_id", p.lesson_id);
  if (p.scope === "tag") q.set("tag_id", p.tag_id);
  if (p.scope === "source") q.set("source_id", p.source_id);
  if (p.scope === "type") { q.set("type", p.type); }
  if (p.scope === "free") { if (p.ids.length) q.set("ids", p.ids.join(",")); else q.set("resume", "1"); }   // no ids: "pick up the pending custom review"
  return q;
}

/** The queue of one entry point; every entry point gets the same item shape and mounts the same `ReviewSession`. */
export async function getQueue(languageId: string, params: ScopeParams): Promise<ReviewCard[]> {
  return apiFetch(`/api/review/${languageId}/queue?${scopeQuery(params)}`, { errorMessage: `Failed to fetch the ${params.scope} queue for language ${languageId}` });
}

/** The lesson's cards of one kind (the lesson study pages show one type at a time), in the server's order. */
export async function getLessonCards(languageId: string, lessonId: string, kind: "vocabulary" | "grammar" | "calligraphy"): Promise<ReviewCard[]> {
  return (await getQueue(languageId, { scope: "lesson", lesson_id: lessonId })).filter((c) => c.kind === kind);
}

/** The page that runs a queue (`/languages/<id>/review/queue?...`): what entry-point buttons link to. */
export function queueHref(languageId: string, params: ScopeParams): string {
  return `/languages/${languageId}/review/queue?${scopeQuery(params)}`;
}

/** The daily review queue was finished: validates today for the streak (once per day). */
export async function completeReview(languageId: string, cards: number): Promise<{ streak: number; validated: boolean; just_validated: boolean }> {
  return apiFetch(`/api/review/${languageId}/complete`, { method: "POST", body: { cards }, errorMessage: "Failed to complete the review" });
}


// --- The pending review lives on the server (RC-29) -------------------------------------------------------------------------------------

/** The server's key of a scope's pending review (`daily`, `lesson:<id>`, `type:<type>`, `free` …): one per language, the custom review's ids are frozen as its pile. */
export function scopeKeyOf(p: ScopeParams): string | null {
  switch (p.scope) {
    case "daily": return "daily";
    case "lesson": return `lesson:${p.lesson_id}`;
    case "tag": return `tag:${p.tag_id}`;
    case "source": return `source:${p.source_id}`;
    case "type": return `type:${p.type}`;
    case "free": return "free";
  }
}

/** The language's one pending review (RC-29): `name` is the lesson, tag or source it is about (null for the others, or when it is gone). */
export type ResumeEntry = { scope_key: string; session_id: string; done: number; total: number; name: string | null };
export type ResumedQueue = { session_id: string; done: string[]; swaps: number; items: ReviewCard[] };
export type ResumeSave = { scope_key: string; session_id: string; card_ids: string[]; queue_len: number; swaps: number; done: string[] };

const resumeUrl = (languageId: string) => `/api/review/${languageId}/resume`;

/** The pending review of the language: a list of at most one entry, for the entry points ("Resume review · 3/12"). */
export async function listResume(languageId: string): Promise<ResumeEntry[]> {
  return apiFetch(resumeUrl(languageId), { cache: "no-store", errorMessage: "Failed to list the pending reviews" });
}

/** The pending review of one scope rebuilt as cards in its stored order, or null when nothing is pending. */
export async function getResumeQueue(languageId: string, scopeKey: string): Promise<ResumedQueue | null> {
  return apiFetch(`${resumeUrl(languageId)}/queue?scope=${encodeURIComponent(scopeKey)}`, { cache: "no-store", errorMessage: "Failed to fetch the pending review" });
}

export async function putResume(languageId: string, body: ResumeSave): Promise<void> {
  await apiFetch(resumeUrl(languageId), { method: "PUT", body, errorMessage: "Failed to save the pending review" });
}

/** `scopeKey`: only drop the review when it still is that one (another may have been started meanwhile). */
export async function deleteResume(languageId: string, scopeKey?: string): Promise<void> {
  await apiFetch(`${resumeUrl(languageId)}${scopeKey ? `?scope=${encodeURIComponent(scopeKey)}` : ""}`, { method: "DELETE", errorMessage: "Failed to drop the pending review" });
}

/** Where "Resume" of a pending review goes: its queue page, which serves the stored pile. */
export function resumeHref(languageId: string, key: string): string {
  const [kind, id = ""] = key.split(":");
  const scope: ScopeParams | null = kind === "lesson" ? { scope: "lesson", lesson_id: id } : kind === "tag" ? { scope: "tag", tag_id: id } : kind === "source" ? { scope: "source", source_id: id }
    : kind === "type" ? { scope: "type", type: id } : kind === "free" ? { scope: "free", ids: [] } : null;
  return scope ? queueHref(languageId, scope) : `/languages/${languageId}/review`;
}

/** Server pages: one review per language, so a page that starts a review while another one is pending goes back to the language page, where the Resume button is.
 *  `ownKey`: the scope this page serves, which may be the pending one (that is a resume). A failing lookup never blocks a review. */
export async function redirectIfOtherPending(languageId: string, ownKey?: string | null): Promise<void> {
  const [entry] = await listResume(languageId).catch(() => []);
  if (entry && entry.scope_key !== ownKey) redirect(`/languages/${languageId}`);
}

/** What a queue page mounts: the pending review of the scope when there is one (its pile, session and answered cards), else the queue as built now. */
export async function getQueueOrResume(languageId: string, params: ScopeParams): Promise<{ items: ReviewCard[]; resume?: { sessionId: string; done: string[]; swaps: number } }> {
  const key = scopeKeyOf(params);
  await redirectIfOtherPending(languageId, key);
  const pending = key ? await getResumeQueue(languageId, key).catch(() => null) : null;      // a failing lookup never blocks a review
  const slots = pending?.items.filter((c) => !c.spare) ?? [];
  // A custom review with ids in the URL is resumed only while those ids hold its cards (a reload); other ids start a new session that replaces the pending one.
  const same = params.scope !== "free" || params.ids.length === 0 || slots.every((c) => params.ids.includes(c.id!));
  if (pending && slots.length && same) return { items: pending.items, resume: { sessionId: pending.session_id, done: pending.done, swaps: pending.swaps } };
  if (params.scope === "free" && params.ids.length === 0) return { items: [] };       // "resume" with nothing pending (finished elsewhere)
  return { items: await getQueue(languageId, params) };
}
