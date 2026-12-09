import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../../..");
function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
        const f = path.join(dir, n);
        return statSync(f).isDirectory() ? walk(f) : [f];
    });
}

describe("one textarea (ui-components.md, Textareas)", () => {
    it("no <textarea> in the client outside AutoResizeTextArea and Field's own test", () => {
        const bad = walk(root).filter((f) => /\.tsx?$/.test(f) && !f.endsWith("noOneOffTextarea.test.ts"))
            .filter((f) => !f.endsWith("autoResizeTextArea.tsx") && !f.endsWith("field.test.tsx"))
            .filter((f) => /<textarea\b/.test(readFileSync(f, "utf8")));
        expect(bad.map((f) => path.relative(root, f))).toEqual([]);
    });
    it("the old AutoSizeTextArea and .input-grow are gone", () => {
        const all = walk(root).filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith("noOneOffTextarea.test.ts"));
        const bad = all.filter((f) => /AutoSizeTextArea|autoSizeTextArea|input-grow/.test(readFileSync(f, "utf8")));
        expect(bad.map((f) => path.relative(root, f))).toEqual([]);
    });
});
