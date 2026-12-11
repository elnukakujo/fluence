import { describe, expect, it } from "vitest";
import { evidenceFor, exerciseOutcome, exerciseSkill, skillFor } from "./skills";
import type Exercise from "@/interface/features/Exercise";

describe("skillFor", () => {
    it("a vocabulary face picks the skill", () => {
        expect(skillFor("voc_1", "front")).toBe("recognition");
        expect(skillFor("voc_1", "back")).toBe("recall");
        expect(skillFor("voc_1")).toBe("recognition");
    });
    it("a listen or speak card overrides the face", () => {
        expect(skillFor("voc_1", "back", "listen")).toBe("recognition");
        expect(skillFor("voc_1", "front", "speak")).toBe("recall");
    });
    it("other kinds have one skill", () => {
        expect(skillFor("gram_1")).toBe("recognition");
        expect(skillFor("call_1")).toBe("recall");
        expect(skillFor("ex_1")).toBe("recall");
    });
});

describe("evidenceFor", () => {
    it("maps the exercise type to how it was answered", () => {
        expect(evidenceFor("quizz")).toBe("multiple_choice");
        expect(evidenceFor("matching")).toBe("matching");
        expect(evidenceFor("speaking")).toBe("spoken");
        expect(evidenceFor("dictation")).toBe("typed");
        expect(evidenceFor("reading")).toBe("self_grade");
    });
});

describe("exerciseOutcome (SC-35: no `rest` any more; what nothing names is the server's presumption)", () => {
    const matching = { id: "ex_1", exercise_type: "matching", related_vocabulary: ["voc_1", "voc_2"],
        content: { pairs: [["a", "b"], ["c", "d"], ["e", "f"]], element_ids: ["voc_1", "voc_1", null] } } as unknown as Exercise;
    it("a pair credits the element it tests (two pairs on one element stay two parts); a linked element no pair tests was not used", () => {
        const o = exerciseOutcome(matching, [1, 0, 1]);
        expect(o.results.map((r) => [r.element_id, r.quality, r.evidence_type])).toEqual([["voc_1", 1, "matching"], ["voc_1", 0, "matching"]]);
        expect(o.notUsed).toEqual(["voc_2"]);
    });
    it("ignores a part whose element is not linked", () => {
        const stray = { ...matching, related_vocabulary: ["voc_2"] } as Exercise;
        expect(exerciseOutcome(stray, [1, 1, 1])).toEqual({ results: [], notUsed: [] });
    });
    it("a quiz (no tagged part) sends nothing: every linked element follows the outcome, all-or-nothing (D2)", () => {
        const quiz = { id: "ex_q", exercise_type: "quizz", related_vocabulary: ["voc_1", "voc_2"], content: { options: ["a"], correct: [0] } } as unknown as Exercise;
        expect(exerciseOutcome(quiz, [])).toEqual({ results: [], notUsed: [] });
    });
    it("an evaluated answer sends used well as 1, used wrongly as 0 and not used as notUsed; a blank-tested element keeps its part", () => {
        const ex = { id: "ex_t", exercise_type: "type_in_the_blank", related_vocabulary: ["voc_1", "voc_2", "voc_3"], related_grammar: ["gram_1"], content: { blanks: [{ answer: "x", element_id: "voc_1" }] } } as unknown as Exercise;
        const v = (element_id: string, verdict: "used_well" | "used_wrong" | "not_used") => ({ element_id, kind: "x", verdict, by: "rule" as const, note: "", quote: null });
        const o = exerciseOutcome(ex, [0.8], [v("voc_1", "used_wrong"), v("voc_2", "used_well"), v("voc_3", "not_used")]);
        expect(o.results.map((r) => [r.element_id, r.quality])).toEqual([["voc_1", 0.8], ["voc_2", 1]]);
        expect(o.notUsed).toEqual(["voc_3"]);
    });
});


describe("exerciseSkill: a vocabulary is credited with the skill of the exercise type", () => {
    it("choosing, matching and reading recognise; typing, ordering, writing and speaking recall", () => {
        for (const t of ["quizz", "true_false", "select_in_the_blank", "matching", "reading"] as const) expect(exerciseSkill(t)).toBe("recognition");
        for (const t of ["answering", "essay", "translate", "organize", "type_in_the_blank", "speaking", "conversation", "dictation"] as const) expect(exerciseSkill(t)).toBe("recall");
    });

    it("a verdict credits a vocabulary with it; grammar and calligraphy keep their own skill", () => {
        const ex = { id: "ex_1", exercise_type: "answering", related_vocabulary: ["voc_1"], related_grammar: ["gram_1"], related_calligraphy: ["call_1"] } as Exercise;
        const all = ["voc_1", "gram_1", "call_1"].map((element_id) => ({ element_id, kind: "x", verdict: "used_well" as const, by: "ai" as const, note: "", quote: "q" }));
        expect(exerciseOutcome(ex, [], all).results.map((r) => [r.element_id, r.skill])).toEqual([["voc_1", "recall"], ["gram_1", "recognition"], ["call_1", "recall"]]);
        expect(exerciseOutcome({ ...ex, exercise_type: "quizz" } as Exercise, [], all).results.map((r) => [r.element_id, r.skill])).toEqual([["voc_1", "recognition"], ["gram_1", "recognition"], ["call_1", "recall"]]);
    });
});
