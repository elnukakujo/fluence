// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import HintTray from "./hintTray";

afterEach(cleanup);
const rows = [{ type: "example" as const, value: "猫在睡觉" }, { type: "shape" as const, value: "c _ _" }];

describe("HintTray", () => {
    it("lists the hints in the order taken, each with its type label, numbered", () => {
        render(<HintTray rows={rows} />);
        const items = within(screen.getByRole("list")).getAllByRole("listitem");
        expect(items.map((li) => li.textContent)).toEqual(["1Example猫在睡觉", "2Shapec _ _"]);
        expect(screen.getByRole("region", { name: "Hints" })).toHaveTextContent("2 used");
    });
    it("Hide and Show are free: aria-expanded flips, the list goes, the summary names the types", async () => {
        render(<HintTray rows={rows} />);
        const toggle = screen.getByRole("button", { name: "Hide" });
        expect(toggle).toHaveAttribute("aria-expanded", "true");
        expect(toggle).toHaveAttribute("title", "Hiding keeps your hints; reading again is free.");
        await userEvent.click(toggle);
        expect(screen.queryByRole("list")).toBeNull();
        expect(screen.getByRole("button", { name: "Show" })).toHaveAttribute("aria-expanded", "false");
        expect(screen.getByRole("region")).toHaveTextContent("Example · Shape");
    });
    it("a row can carry an action (the grammar sheet's Read the full sheet)", async () => {
        const open = vi.fn();
        render(<HintTray rows={[{ type: "grammar", value: "Verb + 了", onAction: open }]} />);
        await userEvent.click(screen.getByRole("button", { name: "Read the full sheet" }));
        expect(open).toHaveBeenCalled();
    });
    it("is absent with no hint taken", () => {
        const { container } = render(<HintTray rows={[]} />);
        expect(container).toBeEmptyDOMElement();
    });
    it("the newest row is marked for the highlight", () => {
        render(<HintTray rows={rows} newest="shape" />);
        expect(screen.getAllByRole("listitem")[1]).toHaveAttribute("data-new");
        expect(screen.getAllByRole("listitem")[0]).not.toHaveAttribute("data-new");
    });
    it("an exercise row can carry the note of the kind it lowers", () => {
        render(<HintTray rows={[{ type: "relatedVocabulary", value: "水", note: "Vocabulary hint used: gain reduced" }, { type: "grammar", value: "x" }]} />);
        const items = within(screen.getByRole("list")).getAllByRole("listitem");
        expect(items[0]).toHaveTextContent("Vocabulary hint used: gain reduced");
        expect(items[1]).not.toHaveTextContent("gain reduced");
    });
});
