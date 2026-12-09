// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReviewCard } from "@/api/review";

const m = vi.hoisted(() => ({ completeReview: vi.fn(), updateScoreById: vi.fn().mockResolvedValue({}) }));
vi.mock("@/api/process", () => ({ updateScoreById: m.updateScoreById }));
vi.mock("@/api/review", () => ({ completeReview: m.completeReview, saveCardNote: vi.fn() }));
vi.mock("@/api/calligraphy", () => ({ submitCalligraphyDrawing: vi.fn() }));
vi.mock("next/navigation", () => ({ useParams: () => ({ language_id: "lang1" }), useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }));

import ReviewSession from "./ReviewSession";

const grammar = { id: "gram_1", kind: "grammar", title: "Subjunctive", explanation: "e", created_at: "2026-01-01T00:00:00", example_sentences: [] } as unknown as ReviewCard;
beforeEach(() => vi.clearAllMocks());

describe("finishing the queue", () => {
    it("a failed /complete is tried again, so the streak day is not lost to one server error", async () => {
        m.completeReview.mockImplementationOnce(() => new Promise((_, no) => setTimeout(() => no(new Error("500")), 300))).mockResolvedValue({ validated: true, just_validated: true, streak: 4 });
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        render(<ReviewSession items={[grammar]} options={{ languageId: "lang1" }} />);
        await userEvent.click(screen.getByText("Click to reveal"));
        await vi.waitFor(() => expect(m.completeReview).toHaveBeenCalledTimes(2), { timeout: 4000 });
        expect(error).toHaveBeenCalled();                 // the failure is reported, not swallowed
        await vi.waitFor(() => expect(screen.getByText(/4/)).toBeInTheDocument());
        error.mockRestore();
    });
});
