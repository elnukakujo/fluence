// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (k: string) => k }));

import ClassicSelectMenu from "./classicSelectMenu";

function Lang({ sheetBelow, onPick = vi.fn() }: { sheetBelow?: number; onPick?: (v: string) => void }) {
    const [v, setV] = useState("en");
    return <ClassicSelectMenu variant="trigger" ariaLabel="Language" options={["en", "fr", "zh"]} selectedOption={v} onChange={(x) => { setV(x as string); onPick(x as string); }}
        triggerContent={(c) => c.toUpperCase()} optionLabel={(c) => ({ en: "English", fr: "Français", zh: "中文" })[c]} optionLang={(c) => c} optionBadge={(c) => c.toUpperCase()}
        footer={<span>Changes the app's words only.</span>} sheetBelow={sheetBelow} popupEnd />;
}
afterEach(() => vi.unstubAllGlobals());
const matches = (m: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: m, media: q, addEventListener() {}, removeEventListener() {} }));

describe("ClassicSelectMenu variant=trigger", () => {
    it("is a button combobox named by ariaLabel showing the chosen value's content, no typing box", () => {
        render(<Lang />);
        const b = screen.getByRole("combobox", { name: "Language" });
        expect(b.tagName).toBe("BUTTON");
        expect(b).toHaveAttribute("aria-haspopup", "listbox");
        expect(b).toHaveTextContent("EN");
        expect(screen.queryByRole("textbox")).toBeNull();
        expect(b).toHaveClass("bar-pill");
    });
    it("opens on click; each row has its own language, a badge, the check on the current one, and the footer", async () => {
        render(<Lang />);
        await userEvent.click(screen.getByRole("combobox"));
        const rows = within(screen.getByRole("listbox")).getAllByRole("option");
        expect(rows.map((r) => r.getAttribute("lang"))).toEqual(["en", "fr", "zh"]);
        expect(rows[1]).toHaveTextContent("Français");
        expect(rows[1]).toHaveTextContent("FR");
        expect(rows[0]).toHaveAttribute("aria-selected", "true");
        expect(screen.getByText("Changes the app's words only.")).toBeInTheDocument();
    });
    it("keyboard: Enter/ArrowDown opens, arrows move, Enter chooses and closes, Escape closes", async () => {
        const onPick = vi.fn();
        render(<Lang onPick={onPick} />);
        screen.getByRole("combobox").focus();
        await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
        expect(onPick).toHaveBeenCalledWith("fr");
        expect(screen.queryByRole("listbox")).toBeNull();
        await userEvent.keyboard("{Enter}");
        expect(screen.getByRole("listbox")).toBeInTheDocument();
        await userEvent.keyboard("{Escape}");
        expect(screen.queryByRole("listbox")).toBeNull();
        expect(screen.getByRole("combobox")).toHaveFocus();
    });
    it("below sheetBelow the list is a bottom sheet with a close button", async () => {
        matches(true);
        render(<Lang sheetBelow={640} />);
        await userEvent.click(screen.getByRole("combobox"));
        const sheet = screen.getByRole("dialog", { name: "Language" });
        expect(within(sheet).getByRole("listbox")).toBeInTheDocument();
        await userEvent.click(within(sheet).getByRole("button", { name: "close" }));
        expect(screen.queryByRole("dialog")).toBeNull();
    });
    it("wide screens keep the popover", async () => {
        matches(false);
        render(<Lang sheetBelow={640} />);
        await userEvent.click(screen.getByRole("combobox"));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(screen.getByRole("listbox")).toBeInTheDocument();
    });
});
