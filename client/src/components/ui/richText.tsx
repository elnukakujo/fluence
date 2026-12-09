import { Children, isValidElement, type ComponentPropsWithoutRef, type ReactNode } from "react";
import Markdown from "./markdown";

const MARKER = /^(?:[-•*] |\d+[.)] )/;

/** The one place that tidies a stored text before it is shown (EX-19): a literal `\n` is a break, CRLF is LF, lines lose edge spaces,
 *  3+ newlines are one blank line, list items split by blank lines become one list, and a single newline stays a visible break. */
export function normaliseText(raw: string): string {
    const text = (raw ?? "").replace(/\\n/g, "\n").replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).join("\n")
        .replace(/\n{3,}/g, "\n\n").trim()
        .replace(/^([-•*] .*)\n\n(?=[-•*] )/gm, "$1\n").replace(/^(\d+[.)] .*)\n\n(?=\d+[.)] )/gm, "$1\n");
    return text.split("\n").map((line, i, all) => (i < all.length - 1 && line !== "" && all[i + 1] !== "" && !MARKER.test(all[i + 1]) ? `${line}  ` : line)).join("\n");
}

/** The script of a block, read from its own text (a French instruction in a Chinese course stays French): Japanese when kana is
 *  present, Chinese when Han characters are at least a third of the letters, otherwise nothing (the browser default). */
export function scriptLang(text: string): "zh-CN" | "ja" | undefined {
    const letters = (text.match(/\p{L}/gu) ?? []).length;
    if (!letters) return undefined;
    const kana = (text.match(/[぀-ヿ]/g) ?? []).length;
    const han = (text.match(/\p{Script=Han}/gu) ?? []).length;
    if (kana && (kana + han) * 3 >= letters) return "ja";
    return han * 3 >= letters ? "zh-CN" : undefined;
}

function textOf(node: ReactNode): string {
    return Children.toArray(node).map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : isValidElement<{ children?: ReactNode }>(c) ? textOf(c.props.children) : "")).join("");
}

const withLang = (Tag: "p" | "li") => function Block({ node: _node, children, ...props }: ComponentPropsWithoutRef<typeof Tag> & { node?: unknown }) {
    return <Tag lang={scriptLang(textOf(children))} {...(props as object)}>{children}</Tag>;
};
const blocks = { p: withLang("p"), li: withLang("li") };

/** Stored exercise text as Markdown: normalised, line breaks kept, lists hanging (`.rt` in globals.css), a `lang` per block. */
export default function RichText({ children, className = "" }: { children?: string | null; className?: string }) {
    const text = normaliseText(children ?? "");
    if (!text) return null;
    return <div className={`rt ${className}`.trim()}><Markdown components={blocks}>{text}</Markdown></div>;
}
