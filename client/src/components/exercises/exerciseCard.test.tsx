// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { everyKind } from "@/test/fixtures/exerciseShapes";

vi.mock("@/api/process", () => ({ updateScoreById: vi.fn().mockResolvedValue({}), evaluateText: vi.fn() }));
vi.mock("@/api/exercise", () => ({ generateLineAudio: vi.fn() }));

import ExerciseRunner from "./exerciseRunner";
import ExerciseCard, { Prompt, Support, Work } from "./exerciseCard";
import { FeedbackPanel } from "./evaluatedFrame";

afterEach(() => vi.restoreAllMocks());

describe("ExerciseCard", () => {
    it("has a head strip with the kind and the attempt dots, then the body", () => {
        const { container } = render(<ExerciseCard type="translate" attempts={1}><Prompt label="Q" text="Hello" /></ExerciseCard>);
        expect(screen.getByText("Translate")).toBeInTheDocument();
        expect(screen.getByRole("img", { name: "Attempt 1 of 3" })).toBeInTheDocument();
        expect(container.querySelectorAll(".xc-head")).toHaveLength(1);
        expect(container.querySelector(".xc-body")).toHaveTextContent("Hello");
    });
    it("shows no dots for a kind without attempts", () => {
        render(<ExerciseCard type="reading"><Work>x</Work></ExerciseCard>);
        expect(screen.queryByRole("img")).toBeNull();
    });
    it("is a form when it has a submit handler", () => {
        const { container } = render(<ExerciseCard type="essay" onSubmit={() => {}}>x</ExerciseCard>);
        expect(container.firstElementChild?.tagName).toBe("FORM");
    });
    it("Support is empty for whitespace and a labelled inset otherwise", () => {
        const { container, rerender } = render(<Support label="Text">{"\n "}</Support>);
        expect(container.firstChild).toBeNull();
        rerender(<Support label="Text">{"a\nb"}</Support>);
        expect(container.querySelector(".xc-support")).toBeInTheDocument();
    });
    it("the result is ONE strip, announced, never a card inside the card", () => {
        const { container } = render(<ExerciseCard type="quizz"><FeedbackPanel correct={false}><p>Nope</p></FeedbackPanel></ExerciseCard>);
        const strip = screen.getByRole("status");
        expect(strip).toHaveClass("xc-result");
        expect(strip).toHaveAttribute("data-v", "ko");
        expect(container.querySelector(".card")).toBeNull();
    });
});

describe("every runner uses the one card", () => {
    it.each(everyKind.map((e) => [e.exercise_type, e] as const))("%s: one card, no nested .card, no .chip, no <hr>, no console error", (_t, exercise) => {
        const err = vi.spyOn(console, "error").mockImplementation(() => {});
        const { container } = render(<ExerciseRunner exercise={exercise} />);
        expect(container.querySelectorAll(".xc")).toHaveLength(1);
        expect(container.querySelector(".xc .card")).toBeNull();
        expect(container.querySelector(".chip")).toBeNull();
        expect(container.querySelector("hr")).toBeNull();
        expect(err).not.toHaveBeenCalled();
    });
});
