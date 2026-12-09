import { describe, expect, it } from "vitest";
import { nineSentenceSelect, germanArticleBlank, longGermanWordBlank, japaneseSixBlanks, literalBackslashN } from "@/test/fixtures/exerciseShapes";
import { blankFlow, gapWidthEm, type Group, type Piece } from "./blankFlow";

const flow = (segments: string[], widths?: number[]) => blankFlow(segments, widths ?? segments.slice(1).map(() => 4));
const gaps = (g: Group[]) => g.flatMap((x) => x.pieces).filter((p): p is Extract<Piece, { t: "gap" }> => p.t === "gap");
const seg = (e: { content?: unknown }) => (e.content as { segments: string[] }).segments;

describe("blankFlow", () => {
    it("a closing punctuation mark sticks to the gap before it", () => {
        const [g] = flow(["Bonjour ", "！ Ça va"]);
        expect(gaps([g])[0].after).toBe("！");
        expect(g.pieces.find((p) => p.t === "text" && p.text.includes("Ça va"))).toBeTruthy();
    });
    it("the short word and an opening quote stick to the gap after them", () => {
        const [g] = flow(["Er sagt „", "“ nicht"]);
        expect(gaps([g])[0].before).toBe("„");
        const [h] = flow(["Ich bin ", " Lars"]);
        expect(gaps([h])[0].before).toBe("bin ");
    });
    it("a CJK comma before a gap is NOT glued, one CJK character is", () => {
        expect(gaps(flow(["我们，", "去"]))[0].before).toBe("");
        expect(gaps(flow(["我们去学校学习", "中文"]))[0].before).toBe("习");
    });
    it("a 14-letter word is not glued to the gap", () => {
        expect(gaps(flow(["Das Donaudampferxy ", "x"]))[0].before).toBe("");
        expect(gaps(flow(["Das Donaudampfe ", "x"]))[0].before).toBe("Donaudampfe ");
    });
    it("a gap wider than 9 em gets no pair at all", () => {
        const [g] = blankFlow(["Ich ", "!"], [12]);
        expect(gaps([g])[0]).toMatchObject({ before: "", after: "" });
    });
    it("a marker line and the lines after it make one item; a new marker or a blank line starts a group", () => {
        const g = flow(["- a\nb ", "\n- c ", "\n\nd ", ""]);
        expect(g).toHaveLength(3);
        expect(g[0].marker).toBe("-");
        expect(g[0].pieces.some((p) => p.t === "br")).toBe(true);
        expect(g[2].marker).toBeUndefined();
    });
    it("a segment with a blank line (nine-sentence exercise) becomes one list of groups, never a rule", () => {
        const g = blankFlow(seg(nineSentenceSelect), [2, 2, 2, 2]);
        expect(g.length).toBeGreaterThanOrEqual(4);
        expect(g.every((x) => x.pieces.length > 0)).toBe(true);
        expect(gaps(g)).toHaveLength(4);
    });
    it("a literal backslash-n is a line break", () => {
        const g = blankFlow(seg(literalBackslashN), [2, 4]);
        expect(JSON.stringify(g)).not.toContain("\\\\n");
        expect(g[0].pieces.some((p) => p.t === "br")).toBe(true);
    });
    it("lang is set once per group, from its whole text", () => {
        const g = blankFlow(seg(japaneseSixBlanks), [4, 4]);
        expect(g[0].lang).toBe("ja");
        expect(blankFlow(seg(germanArticleBlank), [4, 4, 4])[0].lang).toBeUndefined();
    });
    it("keeps every gap, in order, and all the text", () => {
        const g = flow(["a ", " b ", " c"]);
        expect(gaps(g).map((x) => x.i)).toEqual([0, 1]);
        expect(g[0].pieces.map((p) => (p.t === "text" ? p.text : p.t === "gap" ? `${p.before}[${p.i}]${p.after}` : "\n")).join("")).toBe("a [0] b [1] c");
    });
    it("an extra long word still ends in the right place (no crash)", () => {
        expect(gaps(blankFlow(seg(longGermanWordBlank), [8, 4]))).toHaveLength(2);
    });
});

describe("gapWidthEm", () => {
    it("counts CJK as 1 em, other letters as 0.6, never under 3.5", () => {
        expect(gapWidthEm("歌えます")).toBe(4);
        expect(gapWidthEm("Servus")).toBeCloseTo(3.6, 1);
        expect(gapWidthEm("a")).toBe(3.5);
    });
});
