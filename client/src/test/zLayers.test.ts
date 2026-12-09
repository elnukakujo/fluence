import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

// A2: one z-layer scale (ui-components.md). A dialog or backdrop takes the overlay layer, so it is above the sticky review bar.
describe("z-layer scale", () => {
    it("defines the layers once, overlay above bar above content", () => {
        const css = read("app/globals.css");
        const v = (n: string) => Number(new RegExp(`--z-${n}:\\s*(\\d+)`).exec(css)?.[1]);
        expect(v("pop")).toBeLessThan(v("bar"));
        expect(v("bar")).toBeLessThan(v("select"));
        expect(v("select")).toBeLessThan(v("overlay"));
        expect(v("overlay")).toBeLessThan(v("toast"));
    });
    it.each(["components/ui/dialogs/modal.tsx", "components/ui/dialogs/conflictDialog.tsx", "components/ui/selectMenu/entitySelector.tsx", "components/ui/selectMenu/classicSelectMenu.tsx"])(
        "%s uses the overlay layer, no literal z-index", (f) => {
            const src = read(f);
            expect(src).toContain("z-[var(--z-overlay)]");
            expect(src).not.toMatch(/\bz-50\b/);
        });
    it("css backdrops use the overlay token", () => {
        const css = read("app/globals.css");
        for (const sel of [".dialog-backdrop", ".imageviewer-backdrop"]) {
            const block = css.slice(css.indexOf(sel + " {"), css.indexOf("}", css.indexOf(sel + " {")));
            expect(block, sel).toContain("var(--z-overlay)");
        }
    });
    it("the sticky bar uses the bar token and the select popup the select token", () => {
        expect(read("components/elements/formParts.tsx")).toContain("z-[var(--z-bar)]");
        expect(read("components/ui/selectMenu/classicSelectMenu.tsx")).toContain("z-[var(--z-select)]");
    });
});
