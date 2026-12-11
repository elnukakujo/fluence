// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type Exercise from "@/interface/features/Exercise";
import { scoreExercise } from "@/api/process";
import { useAttemptScoring } from "./useAttemptScoring";

vi.mock("@/api/process", () => ({ scoreExercise: vi.fn().mockResolvedValue({}) }));

const ex = { id: "ex1" } as Exercise;
const calls = () => vi.mocked(scoreExercise).mock.calls;

beforeEach(() => vi.mocked(scoreExercise).mockClear());

describe("useAttemptScoring", () => {
    it("a non-final wrong posts nothing; the right attempt posts once, as attempt 2", () => {
        const { result } = renderHook(() => useAttemptScoring(ex));
        act(() => result.current.submit(0));
        expect(calls()).toHaveLength(0);
        act(() => result.current.submit(1));
        expect(calls()).toEqual([
            ["ex1", expect.objectContaining({ final: true, hintUsed: false, attempt: 2, passed: true, results: [] })],
        ]);
        expect(result.current.finished).toBe(true);
        expect(result.current.correct).toBe(true);
    });

    it("ignores a second submit after finishing", () => {
        const { result } = renderHook(() => useAttemptScoring(ex));
        act(() => result.current.submit(1));
        act(() => result.current.submit(0));
        expect(calls()).toHaveLength(1);
    });

    it("miss advances attempts without posting or finishing", () => {
        const { result } = renderHook(() => useAttemptScoring(ex));
        act(() => result.current.miss());
        act(() => result.current.miss());
        expect(result.current.attempts).toBe(2);
        expect(result.current.finished).toBe(false);
        expect(calls()).toHaveLength(0);
    });

    it("reset clears attempts and the double-submit guard", () => {
        const { result } = renderHook(() => useAttemptScoring(ex));
        act(() => result.current.submit(1));
        act(() => result.current.reset());
        expect(result.current.finished).toBe(false);
        act(() => result.current.submit(1));
        expect(calls()).toHaveLength(2); // the first post + the post after reset
    });

    it("changing exercise resets attempts", () => {
        const ex1 = { id: "ex1" } as Exercise;
        const ex2 = { id: "ex2" } as Exercise;
        const { result, rerender } = renderHook(({ e }) => useAttemptScoring(e), { initialProps: { e: ex1 } });
        act(() => result.current.miss());
        expect(result.current.attempts).toBe(1);
        rerender({ e: ex2 });
        expect(result.current.attempts).toBe(0);
    });

    it("each blank credits the element it tests; a linked element no blank tests is NOT sent: the server counts it as used (D2/D3), `rest` is gone", () => {
        const linked = { id: "ex1", exercise_type: "type_in_the_blank", related_vocabulary: ["voc_1", "voc_2"], related_grammar: ["gram_1"],
            content: { segments: ["a", "b", "c"], blanks: [{ answer: "x", element_id: "voc_1" }, { answer: "y", element_id: "voc_2" }] } } as unknown as Exercise;
        const { result } = renderHook(() => useAttemptScoring(linked));
        act(() => result.current.submit(0.5, { final: true, correct: false, parts: [1, 0] }));
        expect(calls()).toHaveLength(1);
        expect(calls()[0][1]).toMatchObject({ passed: false, notUsed: [], skill: "recall", evidenceType: "typed", results: [
            { element_id: "voc_1", quality: 1, skill: "recall", evidence_type: "typed" },   // a typed blank recalls: a vocabulary takes the skill of the exercise type (RD-126)
            { element_id: "voc_2", quality: 0, skill: "recall", evidence_type: "typed" },
        ] });
    });

    it("sends the evaluator's `correct` as `passed` and its verdicts as results / notUsed", () => {
        const linked = { id: "ex1", exercise_type: "essay", related_vocabulary: ["voc_1", "voc_2"] } as unknown as Exercise;
        const v = (element_id: string, verdict: "used_well" | "used_wrong" | "not_used") => ({ element_id, kind: "vocabulary", verdict, by: "rule" as const, note: "", quote: null });
        const { result } = renderHook(() => useAttemptScoring(linked));
        act(() => result.current.submit(0.6, { final: true, correct: true, elements: [v("voc_1", "used_wrong"), v("voc_2", "not_used")] }));
        expect(calls()[0][1]).toMatchObject({ passed: true, notUsed: ["voc_2"], results: [{ element_id: "voc_1", quality: 0 }] });
    });

    it("a quiz posts the outcome and no result at all (all-or-nothing)", () => {
        const quiz = { id: "ex1", exercise_type: "quizz", related_vocabulary: ["voc_1", "voc_2"], content: { options: ["a"], correct: [0] } } as unknown as Exercise;
        const { result } = renderHook(() => useAttemptScoring(quiz));
        act(() => result.current.submit(0, { final: true }));
        expect(calls()[0][1]).toMatchObject({ passed: false, results: [], notUsed: [] });
    });
});
