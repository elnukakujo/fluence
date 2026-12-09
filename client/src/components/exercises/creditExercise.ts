import type Exercise from "@/interface/features/Exercise";
import { scoreExercise, overrideExercise, type ScoreSummary } from "@/api/process";
import { exerciseResults } from "@/utils/skills";
import { hintsToPost, type HintType } from "@/utils/cardHints";
import type { WhyFacts } from "@/utils/scoreWhy";
import type { ActionResult } from "@/components/review/ActionBar";

type Posted = Parameters<typeof overrideExercise>[1];
let last: { id: string; body: Posted } | null = null;   // the attempt just posted: what "I was right" re-credits

/** The hint types taken on each exercise before its attempt is posted, in the order taken (RC-25). The client never lowers a quality itself: the server caps each element by the kind of hint. */
const hints = new Map<string, HintType[]>();
export const hintsTaken = (id: string): HintType[] => hints.get(id) ?? [];
export const takeHint = (id: string, type: HintType) => { if (!hintsTaken(id).includes(type)) hints.set(id, [...hintsTaken(id), type]); return hintsTaken(id); };

/** What the last posted attempt of each exercise did to its elements (the strip in the bar under the card); the bar re-renders when it arrives.
 *  `loading` from the moment the attempt is posted, `failed` when the request fails or answers without a score (RC-27). */
export type CreditSummary = ActionResult;
const summaries = new Map<string, CreditSummary>();
const listeners = new Set<() => void>();
const fromServer = (s: ScoreSummary, why?: WhyFacts): CreditSummary => ({ why, state: "ready", mean: !!s.parts, before: s.before, after: s.after, level: s.level, levelUp: s.level_up, parts: s.parts ?? [], hintCapped: !!s.parts?.some((p) => p.hint_capped) });
const publish = (id: string, s?: CreditSummary | null) => {
    if (s) summaries.set(id, s);
    else summaries.delete(id);
    listeners.forEach((l) => l());
};
export const subscribeSummary = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const summaryOf = (id: string): CreditSummary | null => summaries.get(id) ?? null;
const PENDING: CreditSummary = { state: "loading", mean: true, before: 0, after: 0, level: "learning", levelUp: false };
const settle = (id: string, summary?: ScoreSummary | null, why?: WhyFacts) => publish(id, summary ? fromServer(summary, why) : { ...PENDING, state: "failed" });

/** Post the finished attempt of an exercise: each linked element is credited from the blank / pair that tests it (`parts`), else at `quality`.
 *  The true qualities go to the server with the hint types taken (`hints`); it lowers only the elements of the kind each hint concerns. */
export function creditExercise(ex: Exercise, quality: number, durationMs: number, hintUsed: boolean, attempt: number, parts?: number[]) {
    const taken = hintsTaken(ex.id!);
    hints.delete(ex.id!);
    const results = exerciseResults(ex, quality, parts);
    const list = hintsToPost(taken, hintUsed);          // a multiple-choice answer given with help (hintUsed, no type) is `any`: one step of every kind
    hintUsed = hintUsed || taken.length > 0;
    last = { id: ex.id!, body: { attemptId: crypto.randomUUID(), results, attempt, durationMs, hintUsed, hints: list } };
    publish(ex.id!, PENDING);       // a new attempt: the old strip goes, the loading one takes its place
    return scoreExercise(ex.id!, { results, attempt, final: true, durationMs, hintUsed, hints: list })
        .then((r) => { settle(ex.id!, r?.summary, { correct: r?.correct, total: r?.total, notTyped: results.some((x) => x.evidence_type === "multiple_choice" || x.evidence_type === "matching") }); return r; }).catch((e) => { settle(ex.id!); console.error(e); });
}

/** True while the last posted attempt of this exercise had a wrong part the learner can still dispute. */
export const canOverride = (id: string) => last?.id === id && last.body.results.some((r) => r.quality < 1);

/** A given-up or skipped attempt is not disputable. */
export const forgetAttempt = () => { last = null; hints.clear(); summaries.clear(); listeners.forEach((l) => l()); };

/** "I was right": credit the last attempt at full quality (the server does it once per attempt). */
export function overrideAttempt(id: string) {
    const a = last;
    if (!a || a.id !== id) return Promise.resolve();
    last = null;
    return overrideExercise(id, a.body).then((r) => { if (r?.summary) settle(id, r.summary); return r; }).catch(console.error);
}

/** How the last attempt of this exercise went (for the grammar sheet, RC-22); null when none was posted (given up or skipped). */
export const lastAttempt = (id: string) => (last?.id === id ? { failed: last.body.results.some((r) => r.quality < 1), hintUsed: !!last.body.hintUsed } : null);
