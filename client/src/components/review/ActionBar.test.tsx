// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ActionBar from "./ActionBar";

describe("ActionBar", () => {
    it("holds the grading controls before grading, with no Next", () => {
        render(<ActionBar phase="grade"><button>Good</button></ActionBar>);
        expect(screen.getByRole("button", { name: "Good" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
        expect(screen.getByTestId("action-bar").className).toMatch(/sticky/);          // the element forms' own save bar
    });
    it("sits above the phone's global bottom navigation, not over it", () => {
        render(<ActionBar phase="grade"><button>Good</button></ActionBar>);
        expect(screen.getByTestId("action-bar").className).toContain("bottom-[calc(3.5rem+env(safe-area-inset-bottom))]");
        expect(screen.getByTestId("action-bar").className).toContain("md:bottom-0");
    });
    it("after grading shows the result strip over a Next button; the strip is polite", async () => {
        const onNext = vi.fn();
        render(<ActionBar phase="next" onNext={onNext} result={{ before: 40, after: 58, level: "learning", levelUp: false }} />);
        expect(screen.getByTestId("result-strip")).toHaveTextContent("+18 pointsCard score 40 → 58 · Learning");
        expect(screen.getByTestId("result-strip")).toHaveAttribute("aria-live", "polite");
        expect(screen.queryByTestId("level-up")).toBeNull();
        await userEvent.click(screen.getByRole("button", { name: "Next" }));
        expect(onNext).toHaveBeenCalledTimes(1);
    });
    it("says so when the day's limit was reached, instead of a number that did not move", () => {
        render(<ActionBar phase="next" onNext={() => {}} result={{ before: 7, after: 7, level: "learning", levelUp: false, capped: true }} />);
        expect(screen.getByTestId("result-strip")).toHaveTextContent("Daily limit reached for this card");
        expect(screen.getByTestId("result-strip")).not.toHaveTextContent("Easy");
    });
    it("says a loss and 'no change' in words, not as a bare number pair", () => {
        const { rerender } = render(<ActionBar phase="next" onNext={() => {}} result={{ before: 30, after: 22, level: "learning", levelUp: false }} />);
        expect(screen.getByTestId("result-strip")).toHaveTextContent("−8 points");
        rerender(<ActionBar phase="next" onNext={() => {}} result={{ before: 30, after: 30, level: "learning", levelUp: false }} />);
        expect(screen.getByTestId("result-strip")).toHaveTextContent("No change");
    });
    it("marks a level up only when the card crossed a level", () => {
        render(<ActionBar phase="next" onNext={() => {}} result={{ before: 55, after: 64, level: "known", levelUp: true }} />);
        expect(screen.getByTestId("level-up")).toHaveTextContent("Level up");
    });
    it("Enter and Space move on, but not while typing in a field", async () => {
        const onNext = vi.fn();
        render(<><input aria-label="note" /><ActionBar phase="next" onNext={onNext} result={null} /></>);
        (document.activeElement as HTMLElement)?.blur?.();
        await userEvent.keyboard("{Enter}");
        await userEvent.keyboard(" ");
        expect(onNext).toHaveBeenCalledTimes(2);
        await userEvent.click(screen.getByLabelText("note"));
        await userEvent.keyboard("{Enter}");
        expect(onNext).toHaveBeenCalledTimes(2);
    });
    it("shows custom children in the next phase instead of the default Next (an exercise's own footer)", () => {
        render(<ActionBar phase="next"><button>I was right</button></ActionBar>);
        expect(screen.getByRole("button", { name: "I was right" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
    });
});

const part = (kind: "vocabulary" | "grammar" | "calligraphy", label: string, hint_capped: boolean, over = {}) =>
    ({ element_id: `${kind}_${label}`, kind, label, before: 10, after: 18, level_before: "learning", level_after: "learning", capped: false, hint_capped, ...over });
const exerciseResult = (parts: ReturnType<typeof part>[], over = {}) => ({ state: "ready" as const, mean: true, before: 61, after: 66, level: "learning", levelUp: false, parts, hintCapped: parts.some((p) => p.hint_capped), ...over });

afterEach(() => vi.useRealTimers());

describe("ActionBar: the strip's states (A3)", () => {
    it("loading: real text, a busy polite status, Next enabled and the same strip height", () => {
        render(<ActionBar phase="next" onNext={() => {}} result={{ state: "loading", before: 0, after: 0, level: "learning", levelUp: false }} />);
        const strip = screen.getByTestId("result-strip");
        expect(strip).toHaveTextContent("Updating your score…");
        expect(strip).toHaveAttribute("role", "status");
        expect(strip).toHaveAttribute("aria-busy", "true");
        expect(strip.className).toContain("h-11");
        expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    });
    it("loading, slow: the text says still, after the timeout", () => {
        vi.useFakeTimers();
        render(<ActionBar phase="next" onNext={() => {}} result={{ state: "loading", before: 0, after: 0, level: "learning", levelUp: false }} />);
        act(() => { vi.advanceTimersByTime(6100); });
        expect(screen.getByTestId("result-strip")).toHaveTextContent("Still updating your score…");
    });
    it("failed: icon and words, not only colour, and Next still works", () => {
        render(<ActionBar phase="next" onNext={() => {}} result={{ state: "failed", before: 0, after: 0, level: "learning", levelUp: false }} />);
        expect(screen.getByTestId("result-strip")).toHaveTextContent("Score not confirmed");
        expect(screen.getByTestId("result-strip")).toHaveTextContent("The server did not answer. Next answers are not affected.");
        expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    });
    it("a card whose gain a hint lowered carries a hint note for screen readers; one that no hint touched does not", () => {
        const { rerender } = render(<ActionBar phase="next" onNext={() => {}} result={{ before: 40, after: 50, level: "learning", levelUp: false, hintCapped: true, hintCount: 2 }} />);
        expect(screen.getByTestId("result-strip")).toHaveTextContent("2 hints used: gain reduced");
        rerender(<ActionBar phase="next" onNext={() => {}} result={{ before: 40, after: 50, level: "learning", levelUp: false, hintCapped: false, hintCount: 2 }} />);
        expect(screen.getByTestId("result-strip")).not.toHaveTextContent("gain reduced");
    });
});

describe("ActionBar: an exercise explains its number (A4, round 4 notes)", () => {
    const parts = [part("vocabulary", "水", true), part("vocabulary", "火", true), part("grammar", "是", false)];

    it("is one button: the mean of N elements, collapsed by default", () => {
        render(<ActionBar phase="next" onNext={() => {}} result={exerciseResult(parts)} />);
        const strip = screen.getByRole("button", { name: /\+5 points/ });
        expect(strip).toHaveTextContent("Average of 3 elements · Learning");
        expect(strip).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByTestId("score-details")).toBeNull();
    });
    it("a vocabulary hint puts the note on the vocabulary rows only; the grammar row has none", async () => {
        render(<ActionBar phase="next" onNext={() => {}} result={exerciseResult(parts)} />);
        await userEvent.click(screen.getByTestId("result-strip"));
        const rows = screen.getAllByTestId("score-part");
        expect(rows).toHaveLength(3);
        expect(within(rows[0]).getByTestId("hint-note")).toHaveTextContent("Vocabulary hint used: gain reduced");
        expect(within(rows[1]).getByTestId("hint-note")).toHaveTextContent("Vocabulary hint used: gain reduced");
        expect(within(rows[2]).queryByTestId("hint-note")).toBeNull();
        expect(rows[2]).not.toHaveTextContent(/hint/i);
        expect(screen.getByTestId("score-details")).toHaveTextContent("You used the vocabulary hint");
    });
    it("a grammar hint puts the note on the grammar row only, with its own wording", async () => {
        render(<ActionBar phase="next" onNext={() => {}} result={exerciseResult([part("vocabulary", "水", false), part("grammar", "是", true), part("calligraphy", "火", false)])} />);
        await userEvent.click(screen.getByTestId("result-strip"));
        expect(screen.getAllByTestId("hint-note")).toHaveLength(1);
        expect(screen.getByTestId("hint-note")).toHaveTextContent("Grammar hint used: gain reduced");
    });
    it("no row is noted when no hint lowered anything, and the strip has no bulb text", async () => {
        render(<ActionBar phase="next" onNext={() => {}} result={exerciseResult([part("vocabulary", "水", false), part("grammar", "是", false)])} />);
        await userEvent.click(screen.getByTestId("result-strip"));
        expect(screen.queryByTestId("hint-note")).toBeNull();
        expect(screen.getByTestId("result-strip")).not.toHaveTextContent("gain reduced");
        expect(screen.getByTestId("score-details")).not.toHaveTextContent("You used the");
    });
    it("a level-up row and a daily-limit row say so in words", async () => {
        render(<ActionBar phase="next" onNext={() => {}} result={exerciseResult([part("vocabulary", "水", false, { level_after: "known", before: 55, after: 64 }), part("grammar", "是", false, { capped: true, after: 10 })])} />);
        await userEvent.click(screen.getByTestId("result-strip"));
        const rows = screen.getAllByTestId("score-part");
        expect(rows[0]).toHaveTextContent("Level up");
        expect(rows[1]).toHaveTextContent("Daily limit reached for this card");
    });
    it("Escape closes the details and focus returns to the strip; the Close button does the same", async () => {
        render(<ActionBar phase="next" onNext={() => {}} result={exerciseResult(parts)} />);
        const strip = screen.getByTestId("result-strip");
        await userEvent.click(strip);
        expect(strip).toHaveAttribute("aria-expanded", "true");
        await userEvent.keyboard("{Escape}");
        expect(screen.queryByTestId("score-details")).toBeNull();
        expect(strip).toHaveFocus();
        await userEvent.click(strip);
        await userEvent.click(screen.getByRole("button", { name: "Close" }));
        expect(screen.queryByTestId("score-details")).toBeNull();
        expect(strip).toHaveFocus();
    });
    it("the details never put a number from the constants in the why: only counts and grades", async () => {
        render(<ActionBar phase="next" onNext={() => {}} result={exerciseResult(parts, { why: { correct: 3, total: 4, notTyped: true } })} />);
        await userEvent.click(screen.getByTestId("result-strip"));
        const why = screen.getByTestId("score-details").querySelector("p.flex")!;
        expect(why.textContent).toContain("You answered 3 of 4 correctly.");
        expect(why.textContent).toContain("A multiple-choice answer counts less than a typed one.");
        expect(why.textContent!.replace(/3 of 4/, "")).not.toMatch(/\d/);
    });
    it("an old exercise linked to nothing keeps a plain strip that says so", () => {
        render(<ActionBar phase="next" onNext={() => {}} result={exerciseResult([])} />);
        expect(screen.getByTestId("result-strip")).toHaveTextContent("Old exercise, linked to nothing");
        expect(screen.queryByRole("button", { name: /how the score moved/i })).toBeNull();
    });
});
