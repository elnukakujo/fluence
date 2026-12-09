// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReviewCard } from "@/api/review";

const api = vi.hoisted(() => ({ updateScoreById: vi.fn().mockResolvedValue({}) }));
vi.mock("@/api/process", () => api);
vi.mock("@/api/calligraphy", () => ({ submitCalligraphyDrawing: vi.fn() }));
vi.mock("@/components/exercises/exerciseRunner", () => ({ default: () => <div /> }));
vi.mock("next/navigation", () => ({ useParams: () => ({ language_id: "lang1" }), useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }));
vi.mock("@/components/elements/calligraphyPracticeCanvas", () => ({ default: () => <div data-testid="canvas" /> }));

import ReviewSession from "./ReviewSession";

// the render calls below predate the shell's items/options props: this adapter keeps them (and every assertion) as they were
const ReviewFlashCard = ({ cards, languageId }: { cards: Parameters<typeof ReviewSession>[0]["items"]; languageId?: string }) => <ReviewSession items={cards} options={{ languageId }} />;

const voc = (extra: Record<string, unknown> = {}) => ({
    id: "voc_1", card_id: "voc_1#front", side: "front", created_at: "2026-01-01T00:00:00",
    word: { word: "猫", translation: "cat", phonetic: "māo" },
    example_sentences: [{ text: "猫在睡觉", translation: "The cat sleeps." }],
    front_score: 70, front_difficulty: 0.5, back_score: 70, back_difficulty: 0.5, score: 70, difficulty: 0.5, ...extra,
}) as unknown as ReviewCard;

const flip = () => userEvent.click(screen.getByText("Click to reveal"));
const take = async (label: RegExp) => { await userEvent.click(screen.getByRole("button", { name: /^Hint/ })); await userEvent.click(screen.getByRole("menuitem", { name: label })); };
beforeEach(() => vi.clearAllMocks());

describe("review card: hint menu", () => {
    it("picking Shape shows it in the tray and suggests good; every grade stays available", async () => {
        render(<ReviewFlashCard cards={[voc()]} />);
        await take(/Shape/);
        expect(within(screen.getByRole("region", { name: "Hints" })).getByText("c _ _")).toBeInTheDocument();
        await flip();
        expect(screen.getByRole("button", { name: /Easy/ })).toBeEnabled();
        expect(screen.getByRole("button", { name: /Good/ })).toHaveTextContent("Suggested");
    });

    it("two hints suggest hard, but the grade posted is the true one and the hint types go with it: the server lowers it", async () => {
        render(<ReviewFlashCard cards={[voc()]} />);
        await take(/Shape/);
        await take(/Example/);
        expect(screen.getByText("猫在睡觉")).toBeInTheDocument();
        await flip();
        expect(screen.getByRole("button", { name: /Hard/ })).toHaveTextContent("Suggested");
        await userEvent.click(screen.getByRole("button", { name: /Easy/ }));
        expect(api.updateScoreById).toHaveBeenCalledWith("voc_1", expect.objectContaining({ similarity: 1, hintUsed: true, hints: ["shape", "example"], side: "front", skill: "recognition", evidence: "self_grade" }));
    });

    it("a plain flip posts an empty list: a flip is not a hint", async () => {
        render(<ReviewFlashCard cards={[voc()]} />);
        await flip();
        await userEvent.click(screen.getByRole("button", { name: /Good/ }));
        expect(api.updateScoreById).toHaveBeenCalledWith("voc_1", expect.objectContaining({ hints: [] }));
    });

    it("a quick flip with no hint suggests easy and allows every grade", async () => {
        render(<ReviewFlashCard cards={[voc()]} />);
        await flip();
        expect(screen.getByRole("button", { name: /Easy/ })).toBeEnabled();
        expect(screen.getByRole("button", { name: /Easy/ })).toHaveTextContent("Suggested");
    });

    it("the hint button sits above the card, not under it", async () => {
        render(<ReviewFlashCard cards={[voc()]} />);
        const hint = screen.getByRole("button", { name: /^Hint/ });
        expect(hint.compareDocumentPosition(screen.getByText("Click to reveal")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("a card with nothing new to say has no Hint button", async () => {
        render(<ReviewFlashCard cards={[voc({ example_sentences: [], word: { word: "好", translation: "", phonetic: "hǎo" } })]} />);
        expect(screen.queryByRole("button", { name: /^Hint/ })).toBeNull();
    });

    it("the button says how many hints are used and the best grade that is left", async () => {
        render(<ReviewFlashCard cards={[voc()]} />);
        expect(screen.getByRole("button", { name: /^Hint/ })).toHaveAccessibleName("Hint, No hint used, best grade Easy");
        await take(/Shape/);
        expect(screen.getByRole("button", { name: /^Hint/ })).toHaveAccessibleName("Hint, 1 hint used, best grade Good");
        await take(/Example/);
        expect(screen.getByRole("button", { name: /^Hint/ })).toHaveAccessibleName("Hint, 2 hints used, best grade Hard");
    });

    it("on the back side the hints are about the word and the example is blanked", async () => {
        render(<ReviewFlashCard cards={[voc({ side: "back", card_id: "voc_1#back" })]} />);
        await take(/Shape/);
        expect(screen.queryByText(/Starts with/)).toBeNull();
        expect(screen.getByText("The answer is 1 character long")).toBeInTheDocument();      // a one-character word: its length, never the answer
        await take(/Example/);
        expect(screen.getByText("___在睡觉 — The cat sleeps.")).toBeInTheDocument();
    });

    it("the tray is inside the card's flow, above the answer area", async () => {
        render(<ReviewFlashCard cards={[voc()]} />);
        await take(/Shape/);
        const tray = screen.getByRole("region", { name: "Hints" });
        expect(tray.compareDocumentPosition(screen.getByText("Click to reveal")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(tray.closest(".absolute")).toBeNull();
    });

    it("a learning card already shows its example, so the menu does not offer it", async () => {
        render(<ReviewFlashCard cards={[voc({ score: 10, front_score: 10 })]} />);
        expect(screen.getByText("猫在睡觉")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: /^Hint/ }));
        expect(screen.queryByRole("menuitem", { name: /Example/ })).toBeNull();
        expect(screen.getByRole("menuitem", { name: /Shape/ })).toBeInTheDocument();
    });

    it("the back side never shows the example sentence on the front: it contains the answer", () => {
        render(<ReviewFlashCard cards={[voc({ side: "back", card_id: "voc_1#back", score: 10, back_score: 10 })]} />);
        expect(screen.queryByText("猫在睡觉")).toBeNull();
    });

    it("a learning back card still offers the blanked example as a hint", async () => {
        render(<ReviewFlashCard cards={[voc({ side: "back", card_id: "voc_1#back", score: 10, back_score: 10 })]} />);
        await take(/Example/);
        expect(screen.getByText("___在睡觉 — The cat sleeps.")).toBeInTheDocument();
    });
});

describe("review card: the score strip states", () => {
    const answer = async () => { render(<ReviewFlashCard cards={[voc(), voc({ id: "voc_2", card_id: "voc_2#front" })]} />); await take(/Shape/); await flip(); await userEvent.click(screen.getByRole("button", { name: /Easy/ })); };

    it("says Updating your score while loading, keeps Next enabled, then shows the result with the bulb when a hint lowered it", async () => {
        let done!: (v: unknown) => void;
        api.updateScoreById.mockReturnValueOnce(new Promise((res) => { done = res; }));
        await answer();
        const strip = screen.getByTestId("result-strip");
        expect(strip).toHaveTextContent("Updating your score…");
        expect(strip).toHaveAttribute("aria-busy", "true");
        expect(screen.getByRole("button", { name: /^Next$/ })).toBeEnabled();
        done({ score_before: 10, score_after: 14, level_before: "learning", level_after: "learning", capped: false, hint_capped: true });
        expect(await screen.findByText("+4 points")).toBeInTheDocument();
        expect(screen.getByTestId("result-strip")).toHaveTextContent("1 hint used: gain reduced");
    });

    it("a result no hint lowered has no hint note", async () => {
        api.updateScoreById.mockResolvedValueOnce({ score_before: 10, score_after: 14, level_before: "learning", level_after: "learning", hint_capped: false });
        await answer();
        expect(await screen.findByText("+4 points")).toBeInTheDocument();
        expect(screen.getByTestId("result-strip")).not.toHaveTextContent("gain reduced");
    });

    it("a failed request says Score not confirmed and Next still works", async () => {
        api.updateScoreById.mockRejectedValueOnce(new Error("down"));
        await answer();
        expect(await screen.findByText("Score not confirmed")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /^Next$/ })).toBeEnabled();
    });
});
