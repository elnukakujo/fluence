// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReviewCard } from "@/api/review";

const sync = vi.hoisted(() => ({ syncResume: vi.fn(), dropResume: vi.fn() }));
vi.mock("@/lib/review/resumeSync", () => sync);
vi.mock("@/api/process", () => ({ updateScoreById: vi.fn().mockResolvedValue({}) }));
vi.mock("@/api/calligraphy", () => ({ submitCalligraphyDrawing: vi.fn() }));
vi.mock("@/components/exercises/exerciseRunner", () => ({ default: ({ exercise, onFinished }: { exercise: { id: string }; onFinished?: () => void }) => <div><span data-testid="runner">{exercise.id}</span><button onClick={onFinished}>solve</button></div> }));
vi.mock("next/navigation", () => ({ useParams: () => ({ language_id: "lang1" }), useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }));
vi.mock("@/api/language", () => ({ getLanguageById: vi.fn().mockResolvedValue({ target_iso639_2t: "jpn" }) }));
vi.mock("@/api/review", async (orig) => ({ ...(await orig<typeof import("@/api/review")>()), completeReview: vi.fn().mockResolvedValue({ streak: 1, just_validated: false }) }));

import ReviewSession, { pileOf } from "./ReviewSession";

const ex = (id: string, exercise_type = "essay", spare = false) => ({ id, exercise_type, question: "q", answer: "a", created_at: "2026-01-01T00:00:00", spare }) as unknown as ReviewCard;
const g = (id: string) => ({ id, kind: "grammar", title: id, explanation: "e", example_sentences: [], created_at: "2026-01-01T00:00:00" }) as unknown as ReviewCard;
const opts = { languageId: "lang1", scope: { scope: "daily" } as const };
beforeEach(() => vi.clearAllMocks());

describe("review resume on the server", () => {
    it("the first answer saves the pile and the answered card; the end of the queue drops it", async () => {
        render(<ReviewSession items={[g("g1"), g("g2"), ex("ex_s", "translate", true)]} options={opts} />);
        expect(sync.syncResume).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole("button", { name: /g1/ }));
        await userEvent.click(screen.getByRole("button", { name: "Next" }));
        expect(sync.syncResume).toHaveBeenLastCalledWith("lang1", expect.objectContaining({ scope_key: "daily", card_ids: ["g1", "g2", "ex_s"], queue_len: 2, swaps: 0, done: ["g1"] }));
        await userEvent.click(screen.getByRole("button", { name: /g2/ }));
        expect(sync.dropResume).toHaveBeenCalledWith("lang1", "daily");
    });

    it("a resumed pile starts after the answered cards and keeps the stored session", async () => {
        render(<ReviewSession items={[g("g1"), g("g2")]} options={{ ...opts, resume: { sessionId: "stored1", done: ["g1"], swaps: 0 } }} />);
        expect(screen.getByRole("button", { name: /g2/ })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /g1/ })).toBeNull();
        await userEvent.click(screen.getByRole("button", { name: /g2/ }));
        expect(sync.dropResume).toHaveBeenCalled();           // the only card left was the last one
    });

    it("a swap is saved: the spare takes the slot, the rejected card goes to the spares, the swap count rises", async () => {
        render(<ReviewSession items={[ex("ex_1", "dictation"), ex("ex_2"), ex("ex_s", "translate", true)]} options={opts} />);
        await userEvent.click(screen.getByRole("button", { name: "I can't hear" }));
        expect(sync.syncResume).toHaveBeenLastCalledWith("lang1", expect.objectContaining({ card_ids: ["ex_s", "ex_2", "ex_1"], queue_len: 2, swaps: 1, done: [] }));
        await userEvent.click(screen.getByRole("button", { name: "solve" }));
        await userEvent.click(screen.getByRole("button", { name: "Next Exercise" }));
        expect(sync.syncResume).toHaveBeenLastCalledWith("lang1", expect.objectContaining({ done: ["ex_s"], swaps: 1 }));      // the answered card is the spare
    });

    it("a resumed swapped pile shows the spare in its slot and a further swap goes on counting", async () => {
        render(<ReviewSession items={[ex("ex_s", "translate"), ex("ex_2", "dictation"), ex("ex_1", "essay", true), ex("ex_t", "essay", true)]}
            options={{ ...opts, resume: { sessionId: "st", done: [], swaps: 1 } }} />);
        expect(screen.getByTestId("runner")).toHaveTextContent("ex_s");
        await userEvent.click(screen.getByRole("button", { name: "solve" }));
        await userEvent.click(screen.getByRole("button", { name: "Next Exercise" }));
        await userEvent.click(screen.getByRole("button", { name: "I can't hear" }));
        expect(sync.syncResume).toHaveBeenLastCalledWith("lang1", expect.objectContaining({ swaps: 2, session_id: "st" }));
    });

    it("removes the old browser-only entry of a scope that now lives on the server", () => {
        localStorage.setItem("review-resume:/", JSON.stringify({ ids: [], done: [], sessionId: "old", day: "2026-12-08" }));
        render(<ReviewSession items={[g("g1")]} options={opts} />);
        expect(localStorage.getItem("review-resume:/")).toBeNull();
    });

    it("a custom review (free) is saved like any other scope, its ids frozen as the pile", async () => {
        render(<ReviewSession items={[g("g1"), g("g2")]} options={{ languageId: "lang1", scope: { scope: "free", ids: ["g1"] } }} />);
        await userEvent.click(screen.getByRole("button", { name: /g1/ }));
        await userEvent.click(screen.getByRole("button", { name: "Next" }));
        expect(sync.syncResume).toHaveBeenLastCalledWith("lang1", expect.objectContaining({ scope_key: "free", card_ids: ["g1", "g2"], queue_len: 2, done: ["g1"] }));
    });
});

describe("pileOf", () => {
    it("swaps the rejected card with its spare and names the spare as answered", () => {
        expect(pileOf(["a", "b", "s1", "s2"], 2, { b: { id: "s2" } }, ["a", "b"])).toEqual({ card_ids: ["a", "s2", "s1", "b"], queue_len: 2, done: ["a", "s2"] });
    });
});
