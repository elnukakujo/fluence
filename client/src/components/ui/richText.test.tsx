// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dialogueTranslate, essayBullets, hardWrappedPassage, literalBackslashN, whitespaceSupport } from "@/test/fixtures/exerciseShapes";
import RichText, { normaliseText, scriptLang } from "./richText";

describe("normaliseText", () => {
    it("turns a literal backslash-n into a line break and drops CRLF", () => {
        expect(normaliseText("a\\n b\r\nc")).toBe("a  \nb  \nc");
    });
    it("trims edges, edge spaces of lines and 3+ newlines", () => {
        expect(normaliseText("  a  \n\n\n\n b \n")).toBe("a\n\nb");
    });
    it("keeps a single newline as a hard break (two trailing spaces), a blank line as a paragraph", () => {
        expect(normaliseText("a\nb\n\nc")).toBe("a  \nb\n\nc");
    });
    it("merges list items separated by blank lines into one list", () => {
        expect(normaliseText("- a\n\n- b\n\n1. c\n\n2. d")).toBe("- a\n- b\n\n1. c\n2. d");
    });
    it("whitespace-only is empty", () => {
        expect(normaliseText("\n  \n")).toBe("");
        expect(normaliseText(whitespaceSupport.text_support!)).toBe("");
    });
});

describe("scriptLang", () => {
    it("tells Chinese, Japanese and the rest from the text itself", () => {
        expect(scriptLang("他说中文说得很好。")).toBe("zh-CN");
        expect(scriptLang("来週、友だちが日本に来ます。")).toBe("ja");
        expect(scriptLang("Je ne travaille pas le mercredi.")).toBeUndefined();
        expect(scriptLang("Comment dit-on 你好 en chinois, s'il vous plaît, merci beaucoup?")).toBeUndefined();
    });
});

describe("RichText", () => {
    it("shows each line of a dialogue as a break, never a rule", () => {
        const { container } = render(<RichText>{dialogueTranslate.question!}</RichText>);
        expect(container.querySelector("hr")).toBeNull();
        expect(container.querySelectorAll("li")).toHaveLength(3);
    });
    it("a hard-wrapped passage keeps its wraps as <br>", () => {
        const { container } = render(<RichText>{hardWrappedPassage.text_support!}</RichText>);
        expect(container.querySelectorAll("br")).toHaveLength(1);
        expect(container.querySelectorAll("p")).toHaveLength(3);
    });
    it("puts a lang on each block from its own text", () => {
        const { container } = render(<RichText>{"Bonjour tout le monde.\n\n你好，我是日本人。"}</RichText>);
        const [a, b] = Array.from(container.querySelectorAll("p"));
        expect(a).not.toHaveAttribute("lang");
        expect(b).toHaveAttribute("lang", "zh-CN");
    });
    it("a literal backslash-n becomes a break", () => {
        const { container } = render(<RichText>{literalBackslashN.question!}</RichText>);
        expect(container.textContent).not.toContain("\\n");
        expect(container.querySelectorAll("br")).toHaveLength(1);
    });
    it("list items of an essay prompt hang in a list", () => {
        const { container } = render(<RichText>{essayBullets.question!}</RichText>);
        expect(container.querySelectorAll("li")).toHaveLength(3);
    });
    it("renders nothing for whitespace", () => {
        const { container } = render(<RichText>{"\n  "}</RichText>);
        expect(container.firstChild).toBeNull();
    });
});
