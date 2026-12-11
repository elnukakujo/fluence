// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type Exercise from "@/interface/features/Exercise";
import NoScoreNotice from "./noScoreNotice";

afterEach(cleanup);
const ex = (over: object) => ({ id: "ex_1", exercise_type: "quizz", ...over }) as Exercise;

describe("NoScoreNotice (D6)", () => {
    it("warns when the queue flags no_score", () => {
        render(<NoScoreNotice exercise={ex({ no_score: true })} />);
        expect(screen.getByRole("status")).toHaveTextContent("No score for this exercise");
        expect(screen.getByRole("status")).toHaveTextContent("linked to no vocabulary, grammar or calligraphy element");
    });
    it("warns when a page that has the links finds none", () => {
        render(<NoScoreNotice exercise={ex({ related_vocabulary: [], related_grammar: [], related_calligraphy: [] })} />);
        expect(screen.getByTestId("no-score-notice")).toBeInTheDocument();
    });
    it("says nothing for a linked exercise, or when the links are not known", () => {
        const { rerender } = render(<NoScoreNotice exercise={ex({ no_score: false, related_vocabulary: ["voc_1"] })} />);
        expect(screen.queryByTestId("no-score-notice")).toBeNull();
        rerender(<NoScoreNotice exercise={ex({})} />);
        expect(screen.queryByTestId("no-score-notice")).toBeNull();
    });
});
