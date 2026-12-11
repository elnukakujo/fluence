import type Exercise from "@/interface/features/Exercise";
import { scoreExercise, overrideExercise, type ElementVerdict, type ScoreSummary } from "@/api/process";
import { evidenceFor, exerciseOutcome, exerciseSkill } from "@/utils/skills";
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
const fromServer = (s: ScoreSummary, why?: WhyFacts, passed?: boolean, notes?: CreditSummary["notes"]): CreditSummary => ({ why, passed, notes, state: "ready", mean: !!s.parts, before: s.before, after: s.after, level: s.level, levelUp: s.level_up, parts: s.parts ?? [], hintCapped: !!s.parts?.some((p) => p.hint_capped) });
const publish = (id: string, s?: CreditSummary | null) => {
    if (s) summaries.set(id, s);
    else summaries.delete(id);
    listeners.forEach((l) => l());
};
export const subscribeSummary = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const summaryOf = (id: string): CreditSummary | null => summaries.get(id) ?? null;
const PENDING: CreditSummary = { state: "loading", mean: true, before: 0, after: 0, level: "learning", levelUp: false };
const settle = (id: string, summary?: ScoreSummary | null, why?: WhyFacts, passed?: boolean, scored = true, notes?: CreditSummary["notes"]) =>
    publish(id, !scored ? { ...PENDING, state: "ready", noScore: true, parts: [] } : summary ? fromServer(summary, why, passed, notes) : { ...PENDING, state: "failed" });

/** The reason and the quoted words of each evaluated verdict, for the details panel. */
const notesOf = (elements?: ElementVerdict[]): CreditSummary["notes"] =>
    Object.fromEntries((elements ?? []).filter((e) => e.note || e.quote).map((e) => [e.element_id, { note: e.note, quote: e.quote, by: e.by }]));

/** Post the finished attempt of an exercise: `passed` is the outcome the runner or the evaluator decided (SC-38, default: a perfect score); each linked element is credited from the blank / pair
 *  that tests it (`parts`) or from the evaluator's verdicts (`elements`); the server credits every other linked element by the outcome (SC-35/36). The true qualities go to the server with
 *  the hint types taken (`hints`); it lowers only the elements of the kind each hint concerns. */
export function creditExercise(ex: Exercise, quality: number, durationMs: number, hintUsed: boolean, attempt: number, parts?: number[], opts?: { passed?: boolean; elements?: ElementVerdict[] }) {
    const taken = hintsTaken(ex.id!);
    hints.delete(ex.id!);
    const passed = opts?.passed ?? quality >= 1;
    const { results, notUsed } = exerciseOutcome(ex, parts, opts?.elements);
    const evidenceType = evidenceFor(ex.exercise_type), skill = exerciseSkill(ex.exercise_type);
    const list = hintsToPost(taken, hintUsed);          // a multiple-choice answer given with help (hintUsed, no type) is `any`: one step of every kind
    hintUsed = hintUsed || taken.length > 0;
    last = { id: ex.id!, body: { attemptId: crypto.randomUUID(), results, passed, notUsed, skill, evidenceType, attempt, durationMs, hintUsed, hints: list } };
    publish(ex.id!, PENDING);       // a new attempt: the old strip goes, the loading one takes its place
    return scoreExercise(ex.id!, { results, passed, notUsed, skill, evidenceType, attempt, final: true, durationMs, hintUsed, hints: list })
        .then((r) => { settle(ex.id!, r?.summary, { correct: r?.correct, total: r?.total, notTyped: evidenceType === "multiple_choice" || evidenceType === "matching" }, passed, r?.scored !== false, notesOf(opts?.elements)); return r; }).catch((e) => { settle(ex.id!); console.error(e); });
}

/** True while the last posted attempt of this exercise had a wrong part the learner can still dispute. */
export const canOverride = (id: string) => last?.id === id && (!last.body.passed || last.body.results.some((r) => r.quality < 1));

/** A given-up or skipped attempt is not disputable. */
export const forgetAttempt = () => { last = null; hints.clear(); summaries.clear(); listeners.forEach((l) => l()); };

/** "I was right": credit the last attempt at full quality (the server does it once per attempt). */
export function overrideAttempt(id: string) {
    const a = last;
    if (!a || a.id !== id) return Promise.resolve();
    last = null;
    return overrideExercise(id, a.body).then((r) => { if (r?.summary) settle(id, r.summary, undefined, true); return r; }).catch(console.error);
}

/** How the last attempt of this exercise went (for the grammar sheet, RC-22); null when none was posted (given up or skipped). */
export const lastAttempt = (id: string) => (last?.id === id ? { failed: !last.body.passed || last.body.results.some((r) => r.quality < 1), hintUsed: !!last.body.hintUsed } : null);
