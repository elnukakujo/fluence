// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ getGrammarById: vi.fn(), getVocabularyById: vi.fn(), getCalligraphyById: vi.fn(), scoreExercise: vi.fn().mockResolvedValue({}) }));
vi.mock("@/api/grammar", () => ({ getGrammarById: api.getGrammarById }));
vi.mock("@/api/vocabulary", () => ({ getVocabularyById: api.getVocabularyById }));
vi.mock("@/api/calligraphy", () => ({ getCalligraphyById: api.getCalligraphyById }));
vi.mock("@/api/process", () => ({ scoreExercise: api.scoreExercise, overrideExercise: vi.fn() }));
vi.mock("@/components/elements/grammarCard", () => ({ default: ({ grammar }: { grammar: { explanation: string } }) => <p>{grammar.explanation}</p> }));

import ExerciseHint from "./exerciseHint";
import { creditExercise, forgetAttempt, hintsTaken, summaryOf } from "./creditExercise";

const exercise = { id: "ex_1", exercise_type: "translate", related_grammar: ["gram_1"], related_vocabulary: ["voc_1"], related_calligraphy: ["call_1"] } as never;
const open = () => userEvent.click(screen.getByRole("button", { name: /^Hint/ }));
const pick = async (label: RegExp) => { await open(); await userEvent.click(await screen.findByRole("menuitem", { name: label })); };

beforeEach(() => {
    api.getGrammarById.mockResolvedValue({ id: "gram_1", title: "是 (shì)", explanation: "A is B" });
    api.getVocabularyById.mockResolvedValue({ id: "voc_1", word: { word: "水", translation: "water", phonetic: "shuǐ" } });
    api.getCalligraphyById.mockResolvedValue({ id: "call_1", character: { character: "火", meaning: "fire", phonetic: "huǒ" } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); forgetAttempt(); });

describe("exercise hint (RC-25)", () => {
    it("offers the three types, each saying which kind's gain it lowers; nothing is fetched until one is taken", async () => {
        render(<ExerciseHint exercise={exercise} />);
        await screen.findByRole("button", { name: /^Hint/ });
        expect(api.getVocabularyById).not.toHaveBeenCalled();
        await open();
        const items = await screen.findAllByRole("menuitem");
        expect(items.map((i) => i.textContent)).toEqual([
            expect.stringContaining("Grammar sheet"), expect.stringContaining("Related vocabulary"), expect.stringContaining("Related characters"),
        ]);
        expect(items[0]).toHaveTextContent("Lowers grammar gain");
        expect(items[1]).toHaveTextContent("Lowers vocabulary gain");
        expect(items[2]).toHaveTextContent("Lowers characters gain");
    });

    it("the vocabulary hint shows the words in the tray with the kind note, and takes one hint of that type", async () => {
        render(<ExerciseHint exercise={exercise} />);
        await screen.findByRole("button", { name: /^Hint/ });
        await pick(/Related vocabulary/);
        const tray = await screen.findByRole("region", { name: "Hints" });
        expect(await within(tray).findByText("water")).toBeInTheDocument();
        expect(tray).toHaveTextContent("Vocabulary hint used: gain reduced");
        expect(tray).not.toHaveTextContent("fire");
        expect(hintsTaken("ex_1")).toEqual(["relatedVocabulary"]);
        expect(screen.getByRole("button", { name: /^Hint/ })).toHaveAccessibleName("Hint, 1 hint used: vocabulary gain reduced");
    });

    it("the grammar sheet never renders inline: the tray holds one line and Read the full sheet; the dialog holds the sheet", async () => {
        render(<ExerciseHint exercise={exercise} />);
        await screen.findByRole("button", { name: /^Hint/ });
        await pick(/Grammar sheet/);
        const dialog = await screen.findByRole("dialog");
        expect(await within(dialog).findByText("A is B")).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
        const tray = screen.getByRole("region", { name: "Hints" });
        expect(tray).not.toHaveTextContent("A is B");
        expect(tray).toHaveTextContent("Grammar: 是 (shì)");
        await userEvent.click(within(tray).getByRole("button", { name: "Read the full sheet" }));
        expect(await screen.findByRole("dialog")).toHaveTextContent("A is B");
        expect(hintsTaken("ex_1")).toEqual(["grammar"]);              // reading again cost nothing
    });

    it("a grammar the card already shows below (hard grammar) is not offered", async () => {
        api.getGrammarById.mockResolvedValue({ id: "gram_1", title: "是 (shì)", explanation: "A is B", difficulty: 99 });
        render(<ExerciseHint exercise={{ ...(exercise as object), id: "ex_hard" } as never} />);
        await open();
        await screen.findByRole("menuitem", { name: /Related vocabulary/ });
        expect(screen.queryByRole("menuitem", { name: /Grammar sheet/ })).toBeNull();
    });

    it("an exercise linked to nothing has no Hint button", async () => {
        render(<ExerciseHint exercise={{ id: "ex_2" } as never} />);
        expect(screen.queryByRole("button", { name: /^Hint/ })).toBeNull();
    });

    it("taking the same type twice is one hint", async () => {
        render(<ExerciseHint exercise={exercise} />);
        await screen.findByRole("button", { name: /^Hint/ });
        await pick(/Related characters/);
        await pick(/Related characters/);
        expect(hintsTaken("ex_1")).toEqual(["relatedCharacters"]);
    });

    it("the attempt posts the true qualities and the types taken as the server names them: the client lowers nothing", async () => {
        render(<ExerciseHint exercise={exercise} />);
        await screen.findByRole("button", { name: /^Hint/ });
        await pick(/Related vocabulary/);
        await pick(/Grammar sheet/);
        await creditExercise({ ...(exercise as object), related_vocabulary: ["voc_1"] } as never, 1, 1000, false, 1);
        const body = api.scoreExercise.mock.calls[0][1];
        expect(body.hintUsed).toBe(true);
        expect(body.hints).toEqual(["vocabulary", "grammar"]);
        expect(body.results.every((r: { quality: number }) => r.quality === 1)).toBe(true);
        expect(hintsTaken("ex_1")).toEqual([]);                          // spent with the attempt
    });

    it("an attempt with no hint posts an empty list; a multiple-choice answer given with help posts any", async () => {
        await creditExercise(exercise, 1, 10, false, 1);
        expect(api.scoreExercise.mock.calls[0][1].hints).toEqual([]);
        await creditExercise(exercise, 1, 10, true, 1);
        expect(api.scoreExercise.mock.calls[1][1].hints).toEqual(["any"]);
    });

    it("the strip is loading from the post, failed when the server answers without a score, ready with the parts when it does", async () => {
        let done!: (v: unknown) => void;
        api.scoreExercise.mockReturnValueOnce(new Promise((res) => { done = res; }));
        const pending = creditExercise({ id: "ex_s" } as never, 1, 10, false, 1);
        expect(summaryOf("ex_s")?.state).toBe("loading");
        done({});
        await pending;
        expect(summaryOf("ex_s")?.state).toBe("failed");
        api.scoreExercise.mockResolvedValueOnce({ correct: 1, total: 2, summary: { before: 10, after: 20, level: "learning", level_up: false, parts: [{ element_id: "voc_1", kind: "vocabulary", label: "水", before: 10, after: 20, level_before: "learning", level_after: "learning", capped: false, hint_capped: true }] } });
        await creditExercise({ id: "ex_s" } as never, 1, 10, false, 1);
        expect(summaryOf("ex_s")).toMatchObject({ state: "ready", mean: true, hintCapped: true, why: { correct: 1, total: 2 } });
    });
});
