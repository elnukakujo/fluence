// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReviewCard } from "@/api/review";

vi.mock("@/api/process", () => ({ scoreExercise: vi.fn().mockResolvedValue({}), overrideExercise: vi.fn() }));
vi.mock("@/api/calligraphy", () => ({ submitCalligraphyDrawing: vi.fn(), getCalligraphyById: vi.fn() }));
vi.mock("@/api/grammar", () => ({ getGrammarById: vi.fn() }));
vi.mock("@/api/vocabulary", () => ({ getVocabularyById: vi.fn().mockResolvedValue({ id: "voc_1", word: { word: "水", translation: "water", phonetic: "shuǐ" } }) }));
vi.mock("next/navigation", () => ({ useParams: () => ({ language_id: "lang1" }), useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }));
vi.mock("@/api/language", () => ({ getLanguageById: vi.fn().mockResolvedValue({ target_iso639_2t: "jpn" }) }));

import ReviewSession from "./ReviewSession";
import { forgetAttempt } from "@/components/exercises/creditExercise";

const quiz = { id: "ex_1", exercise_type: "quizz", question: "PROMPT", answer: "a", content: { options: ["opt-a", "opt-b"], correct: [0] }, related_vocabulary: ["voc_1"], created_at: "2026-01-01T00:00:00" } as unknown as ReviewCard;
afterEach(() => { cleanup(); forgetAttempt(); });

describe("review: the exercise hint tray", () => {
    it("a real quiz in the review: the tray sits between its question and its options, the line under Check goes once answered", async () => {
        render(<ReviewSession items={[quiz]} options={{ languageId: "lang1" }} />);
        await userEvent.click(await screen.findByRole("button", { name: /^Hint/ }));
        await userEvent.click(await screen.findByRole("menuitem", { name: /Related vocabulary/ }));
        const tray = await screen.findByRole("region", { name: "Hints" });
        const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        expect(after(screen.getByText("PROMPT"), tray)).toBe(true);
        expect(after(tray, screen.getByRole("button", { name: "opt-a" }))).toBe(true);
        const line = document.querySelector('[data-hint-slot="line"] p')!;
        expect(line).toHaveTextContent("Gain reduced for: vocabulary");
        await userEvent.click(screen.getByRole("button", { name: "opt-a" }));
        await userEvent.click(screen.getByRole("button", { name: /^check/i }));
        expect(screen.getByRole("region", { name: "Hints" })).toBeInTheDocument();     // the tray stays, where it was
        expect(screen.queryByText(/Gain reduced for/)).toBeNull();                      // the promise is over once the attempt is posted
    });
});
