// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import HintMenu from "./hintMenu";
import type { HintType } from "@/utils/cardHints";

const OPTS = (["shape", "example", "wordType"] as HintType[]).map((type) => ({ type }));
afterEach(cleanup);
const setup = (taken: HintType[] = [], over: Partial<Parameters<typeof HintMenu>[0]> = {}) => {
    const onPick = vi.fn();
    const r = render(<HintMenu options={OPTS} taken={taken} count={taken.length} onPick={onPick} {...over} />);
    return { onPick, ...r };
};
const button = () => screen.getByRole("button", { name: /^Hint/ });

describe("HintMenu", () => {
    it("is an action menu button with one pip per option; the name carries count and best grade, not the colour", () => {
        setup(["shape", "example"]);
        expect(button()).toHaveAttribute("aria-haspopup", "menu");
        expect(button()).toHaveAttribute("aria-expanded", "false");
        expect(button()).toHaveAccessibleName("Hint, 2 hints used, best grade Hard");
        const pips = button().querySelectorAll("[data-pip]");
        expect(pips).toHaveLength(3);
        expect([...pips].map((p) => p.getAttribute("data-pip"))).toEqual(["filled", "filled", "empty"]);
    });
    it("none used: best grade Easy; one used: Good; the pip colour class follows the grade", () => {
        const { unmount } = setup();
        expect(button()).toHaveAccessibleName("Hint, No hint used, best grade Easy");
        unmount();
        setup(["shape"]);
        expect(button()).toHaveAccessibleName("Hint, 1 hint used, best grade Good");
        expect(button().querySelector("[data-pip=filled]")).toHaveClass("text-success-text");
    });
    it("3rd and 4th hint: the count rises, the grade stays Hard, nothing is disabled", async () => {
        setup(["shape", "example", "wordType"], { options: [...OPTS, { type: "phonetic" }], count: 4 });
        expect(button()).toHaveAccessibleName("Hint, 4 hints used, best grade Hard");
        await userEvent.click(button());
        expect(screen.getByText(/already Hard/)).toBeInTheDocument();
        for (const mi of screen.getAllByRole("menuitem")) expect(mi).toBeEnabled();
    });
    it("the pips keep the same width from 0 to 3 hints", () => {
        const w = (taken: HintType[]) => { const { container, unmount } = setup(taken); const n = container.querySelectorAll("[data-pip]").length; unmount(); return n; };
        expect([0, 1, 2, 3].map((n) => w(OPTS.slice(0, n).map((o) => o.type)))).toEqual([3, 3, 3, 3]);
    });
    it("opens on click with rows in the menu order, the first untaken row focused; taken rows say Shown, others the price", async () => {
        setup(["shape"]);
        await userEvent.click(button());
        expect(button()).toHaveAttribute("aria-expanded", "true");
        const items = screen.getAllByRole("menuitem");
        expect(items).toHaveLength(3);
        expect(items[0]).toHaveTextContent("Shown");
        expect(items[1]).toHaveTextContent("Best: Hard");
        expect(items[1]).toHaveFocus();
    });
    it("arrows, Home and End walk the rows; Enter takes the focused one and focus returns to the button", async () => {
        const { onPick } = setup();
        await userEvent.click(button());
        await userEvent.keyboard("{ArrowDown}");
        expect(screen.getAllByRole("menuitem")[1]).toHaveFocus();
        await userEvent.keyboard("{End}");
        expect(screen.getAllByRole("menuitem")[2]).toHaveFocus();
        await userEvent.keyboard("{Home}");
        expect(screen.getAllByRole("menuitem")[0]).toHaveFocus();
        await userEvent.keyboard("{ArrowDown}{Enter}");
        expect(onPick).toHaveBeenCalledWith("example");
        expect(screen.queryByRole("menu")).toBeNull();
        expect(button()).toHaveFocus();
    });
    it("Escape closes and returns focus; re-opening a taken hint is free (the row is still pickable)", async () => {
        const { onPick } = setup(["shape"]);
        await userEvent.click(button());
        await userEvent.keyboard("{Escape}");
        expect(screen.queryByRole("menu")).toBeNull();
        expect(button()).toHaveFocus();
        await userEvent.click(button());
        await userEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: /Shape/ }));
        expect(onPick).toHaveBeenCalledWith("shape");
    });
    it("announces what was taken in a polite live region", () => {
        setup(["shape"], { lastTaken: "shape" });
        expect(screen.getByRole("status")).toHaveTextContent("Shape shown. 1 hint used, best grade Good.");
    });
    it("no options, no button", () => {
        const { container } = render(<HintMenu options={[]} taken={[]} count={0} onPick={() => {}} />);
        expect(container).toBeEmptyDOMElement();
    });
    it("the phone sheet is above the review bar and fills the width; the popover from sm up", async () => {
        setup();
        await userEvent.click(button());
        const panel = screen.getByRole("menu").parentElement!;
        expect(panel.className).toContain("z-[var(--z-overlay)]");
        expect(panel.className).toContain("inset-x-0");
        expect(panel.className).toContain("sm:absolute");
    });
});

describe("HintMenu on an exercise (round 4: per kind)", () => {
    const EX = (["grammar", "relatedVocabulary", "relatedCharacters"] as HintType[]).map((type) => ({ type }));
    const ex = (taken: HintType[] = []) => render(<HintMenu scope="exercise" options={EX} taken={taken} count={taken.length} onPick={vi.fn()} />);
    it("names the kind each hint lowers instead of a best grade, and says the rule per kind", async () => {
        ex();
        expect(button()).toHaveAccessibleName("Hint, No hint used: full gain on every element");
        await userEvent.click(button());
        const items = screen.getAllByRole("menuitem");
        expect(items.map((i) => i.textContent)).toEqual([expect.stringContaining("Lowers grammar gain"), expect.stringContaining("Lowers vocabulary gain"), expect.stringContaining("Lowers characters gain")]);
        expect(screen.getByText(/own kind only/)).toBeInTheDocument();
        expect(screen.queryByText(/best grade/i)).toBeNull();
    });
    it("one hint used: the name says which kind's gain is reduced; every pip is one colour", () => {
        ex(["relatedVocabulary"]);
        expect(button()).toHaveAccessibleName("Hint, 1 hint used: vocabulary gain reduced");
        expect(button().querySelector("[data-pip=filled]")).toHaveClass("text-accent-text");
    });
    it("several kinds are all named", () => {
        ex(["grammar", "relatedCharacters"]);
        expect(button()).toHaveAccessibleName("Hint, 2 hints used: grammar, characters gain reduced");
    });
});

