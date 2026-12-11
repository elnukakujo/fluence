import type Exercise from "@/interface/features/Exercise";
import { elementKindOf } from "@/api/elementKinds";
import type { ElementVerdict, ExerciseResult } from "@/api/process";

export type Skill = "recognition" | "recall";
export type Evidence = "typed" | "spoken" | "self_grade" | "multiple_choice" | "matching";

/** The skill an answer on an element trains. A vocabulary face decides: front = recognition, back = recall; a listen card recognises, a speak card recalls.
 *  Grammar is recognition; calligraphy, characters and exercises are recall. The server rejects a skill the kind does not have. */
export function skillFor(elementId: string, side?: "front" | "back", mode?: "listen" | "speak"): Skill {
    const kind = elementKindOf(elementId)?.kind;
    if (kind === "grammar") return "recognition";
    if (kind !== "vocabulary") return "recall";
    return mode ? (mode === "speak" ? "recall" : "recognition") : side === "back" ? "recall" : "recognition";
}

/** The skill an exercise type trains on a vocabulary (not the element kind's default): choosing, matching or just reading recognises;
 *  producing it (typing, ordering, writing, speaking, dictation) recalls. Listening and speaking have no score row of their own yet, so they count as recall. */
export function exerciseSkill(type: Exercise["exercise_type"]): Skill {
    switch (type) {
        case "quizz": case "true_false": case "select_in_the_blank": case "matching": case "reading": return "recognition";
        default: return "recall";
    }
}

/** How an exercise answer was given (the server weights it: typed and spoken count most, picking from options least). */
export function evidenceFor(type: Exercise["exercise_type"]): Evidence {
    switch (type) {
        case "quizz": case "true_false": case "select_in_the_blank": return "multiple_choice";
        case "matching": return "matching";
        case "speaking": case "conversation": return "spoken";
        case "reading": return "self_grade";      // marked done, not tested
        default: return "typed";                  // answering, essay, translate, organize, type-in-the-blank, dictation
    }
}

/** The element each blank / pair of an exercise tests (undefined = none recorded). */
function partElements(ex: Exercise): (string | undefined)[] {
    const c = ex.content as { blanks?: { element_id?: string }[]; element_ids?: (string | null)[] } | undefined;
    return c?.blanks ? c.blanks.map((b) => b.element_id) : (c?.element_ids ?? []).map((id) => id ?? undefined);
}

/** What an exercise attempt says about each linked element (DM-6, DM-57), for the server's per-element credit (SC-35/36).
 *  `results` = the quality of each blank / pair that names a linked element (the server averages parts of one element) and the used well (1) / used wrongly (0) verdicts of an
 *  evaluated answer; `notUsed` = linked elements found not used (a closed kind whose parts tag elements, and the verdicts). An element nothing names is NOT sent: the server counts
 *  it as used and it follows the outcome (a quiz is all-or-nothing, an unsure AI counts as used, D2/D3). */
export function exerciseOutcome(ex: Exercise, parts?: number[], verdicts?: ElementVerdict[]): { results: ExerciseResult[]; notUsed: string[] } {
    const linked = [...(ex.related_vocabulary ?? []), ...(ex.related_grammar ?? []), ...(ex.related_calligraphy ?? [])];
    const evidence_type = evidenceFor(ex.exercise_type);
    const make = (element_id: string, q: number): ExerciseResult => ({ element_id, quality: q, skill: elementKindOf(element_id)?.kind === "vocabulary" ? exerciseSkill(ex.exercise_type) : skillFor(element_id), evidence_type });
    const ids = partElements(ex);
    const tested = (parts ?? []).flatMap((q, i) => (ids[i] && linked.includes(ids[i]!) ? [make(ids[i]!, q)] : []));
    const covered = new Set(tested.map((r) => r.element_id));
    const judged = (verdicts ?? []).filter((v) => linked.includes(v.element_id) && !covered.has(v.element_id));
    const results = [...tested, ...judged.filter((v) => v.verdict !== "not_used").map((v) => make(v.element_id, v.verdict === "used_well" ? 1 : 0))];
    const notUsed = judged.filter((v) => v.verdict === "not_used").map((v) => v.element_id);
    if (tested.length && (ex.exercise_type === "select_in_the_blank" || ex.exercise_type === "matching")) notUsed.push(...linked.filter((id) => !covered.has(id)));    // the parts name what they test: the rest was not used
    return { results, notUsed };
}
