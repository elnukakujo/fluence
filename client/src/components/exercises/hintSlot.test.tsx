// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/process", () => ({ scoreExercise: vi.fn().mockResolvedValue({}), overrideExercise: vi.fn(), evaluateText: vi.fn(), evaluateSpeech: vi.fn() }));
vi.mock("@/api/exercise", () => ({ generateLineAudio: vi.fn() }));
vi.mock("@/api/grammar", () => ({ getGrammarById: vi.fn().mockResolvedValue(null) }));
vi.mock("@/api/vocabulary", () => ({ getVocabularyById: vi.fn().mockResolvedValue({ id: "voc_1", word: { word: "水", translation: "water", phonetic: "shuǐ" } }) }));
vi.mock("@/api/calligraphy", () => ({ getCalligraphyById: vi.fn().mockResolvedValue({ id: "call_1", character: { character: "火", meaning: "fire", phonetic: "huǒ" } }) }));
vi.mock("@/components/media/audioRecorder", () => ({ default: () => <button type="button">Record</button> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/dynamic", () => ({ default: () => () => <button type="button">Record</button> }));

import ExerciseHint from "./exerciseHint";
import ExerciseRunner from "./exerciseRunner";
import { HintSlotProvider } from "./hintSlot";
import { forgetAttempt, takeHint } from "./creditExercise";
import type Exercise from "@/interface/features/Exercise";

const speakers = [{ id: "s1", name: "A", isUser: false }, { id: "s2", name: "B", isUser: true }];
const lines = [{ speakerId: "s1", text: "ANSWER-LINE", audioIndex: null, translation: null }, { speakerId: "s2", text: "second", audioIndex: null }];

// For every runner type: the node that is the prompt, the node that is the answer area. The tray must sit after the first and before the second.
const RUNNERS: { type: string; content: unknown; question?: string; prompt: () => HTMLElement; answer: () => HTMLElement }[] = [
    { type: "essay", content: null, prompt: () => screen.getByText("PROMPT"), answer: () => screen.getByRole("textbox") },
    { type: "answering", content: null, prompt: () => screen.getByText("PROMPT"), answer: () => screen.getByRole("textbox") },
    { type: "translate", content: null, prompt: () => screen.getByText("PROMPT"), answer: () => screen.getByRole("textbox") },
    { type: "speaking", content: null, prompt: () => screen.getByText("PROMPT"), answer: () => screen.getByRole("button", { name: /show example/i }) },
    { type: "type_in_the_blank", content: { segments: ["a ", " b"], blanks: [{ answer: "x" }] }, prompt: () => screen.getByText("SUPPORT"), answer: () => screen.getByRole("textbox") },
    { type: "select_in_the_blank", content: { segments: ["a ", " b"], blanks: [{ answer: "x", options: ["x", "y"] }] }, prompt: () => screen.getByText("SUPPORT"), answer: () => screen.getByRole("button", { name: /check answers/i }) },
    { type: "matching", content: { pairs: [["a", "b"]] }, prompt: () => screen.getByText("SUPPORT"), answer: () => screen.getAllByRole("button", { name: /^[ab]$/ })[0] },
    { type: "organize", content: { items: ["a", "b"], answer_order: [1, 0] }, prompt: () => screen.getByText("SUPPORT"), answer: () => screen.getByRole("button", { name: /check answers/i }) },
    { type: "true_false", content: { statement: "PROMPT", answer: true }, prompt: () => screen.getByText("PROMPT"), answer: () => screen.getByRole("button", { name: "True" }) },
    { type: "quizz", content: { options: ["opt-a", "opt-b"], correct: [0] }, prompt: () => screen.getByText("PROMPT"), answer: () => screen.getByRole("button", { name: "opt-a" }) },
    { type: "reading", content: { speakers: speakers.slice(0, 1), lines }, prompt: () => screen.getByText("PROMPT"), answer: () => screen.getByText("ANSWER-LINE") },
    { type: "dictation", content: { lines: [lines[0]] }, prompt: () => screen.getByText("PROMPT"), answer: () => screen.getByRole("textbox") },
    { type: "conversation", content: null, question: JSON.stringify({ speakers, lines: [lines[0], lines[1]] }), prompt: () => screen.getByText("SUPPORT"), answer: () => screen.getByText("ANSWER-LINE") },
];

const make = (type: string, content: unknown, question = "PROMPT") => ({
    id: "ex_1", exercise_type: type, content, question, text_support: "SUPPORT", answer: "a", audio_files: [], image_files: [],
    related_vocabulary: ["voc_1"], related_grammar: [], related_calligraphy: [],
} as unknown as Exercise);
const body = (ex: Exercise) => render(<HintSlotProvider exercise={ex}><ExerciseHint exercise={ex} /><ExerciseRunner exercise={ex} /></HintSlotProvider>);
const before = (a: HTMLElement, b: HTMLElement) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => { takeHint("ex_1", "relatedVocabulary"); });
afterEach(() => { cleanup(); forgetAttempt(); });

describe("the exercise hint tray sits between the prompt and the answer area (RC-25), for every runner type", () => {
    it.each(RUNNERS)("$type", async ({ type, content, question, prompt, answer }) => {
        body(make(type, content, question));
        const tray = await screen.findByRole("region", { name: "Hints" });
        expect(before(prompt(), tray)).toBe(true);
        expect(before(tray, answer())).toBe(true);
    });

    it("a runner that renders no slot (dictation without audio, an empty content) still shows the tray, above the runner", async () => {
        const ex = make("dictation", { lines: [lines[0]] });
        (ex as { needs?: string[] }).needs = ["audio"];
        body(ex);
        const tray = await screen.findByRole("region", { name: "Hints" });
        expect(before(tray, screen.getByText("PROMPT"))).toBe(true);
    });

    it("without a provider the tray stays right under the row (the old place)", async () => {
        const ex = make("quizz", { options: ["opt-a"], correct: [0] });
        render(<><ExerciseHint exercise={ex} /><ExerciseRunner exercise={ex} /></>);
        const tray = await screen.findByRole("region", { name: "Hints" });
        expect(before(tray, screen.getByText("PROMPT"))).toBe(true);
    });
});

describe("the line under Check: 'Gain reduced for …'", () => {
    const quiz = (extra: Partial<Exercise> = {}) => ({ ...make("quizz", { options: ["opt-a", "opt-b"], correct: [0] }), ...extra }) as Exercise;
    const line = () => document.querySelector('[data-hint-slot="line"] p') as HTMLElement;

    it("sits under the Check button, in a polite live region whose height is held before any hint", () => {
        forgetAttempt();      // no hint taken
        body(quiz());
        const check = screen.getByRole("button", { name: /^check/i });
        expect(before(check, line())).toBe(true);
        expect(line()).toHaveAttribute("aria-live", "polite");
        expect(line()).toHaveTextContent("");
        expect(line()).toHaveClass("min-h-5");
    });

    it("names the kinds the hints taken lower, in the order taken", async () => {
        takeHint("ex_1", "relatedCharacters");
        body(quiz({ related_calligraphy: ["call_1"] }));
        await screen.findByRole("region", { name: "Hints" });
        expect(line()).toHaveTextContent("Gain reduced for: vocabulary, characters");
    });

    it("says nothing for a hint whose kind the exercise no longer credits, nor once the attempt is over", async () => {
        body(quiz({ related_vocabulary: [] }));
        expect(line()).toHaveTextContent("");
        cleanup();
        const ex = quiz();
        const view = render(<HintSlotProvider exercise={ex}><ExerciseHint exercise={ex} /><ExerciseRunner exercise={ex} /></HintSlotProvider>);
        await screen.findByRole("region", { name: "Hints" });
        expect(line()).toHaveTextContent("Gain reduced for: vocabulary");
        view.rerender(<HintSlotProvider exercise={ex}><ExerciseHint exercise={ex} finished /><ExerciseRunner exercise={ex} /></HintSlotProvider>);
        expect(line()).toHaveTextContent("");
    });

    it("a runner without a Check button (matching) shows the line right under the tray", async () => {
        body(make("matching", { pairs: [["a", "b"]] }));
        const tray = await screen.findByRole("region", { name: "Hints" });
        expect(tray.nextElementSibling).toHaveTextContent("Gain reduced for: vocabulary");
    });
});
