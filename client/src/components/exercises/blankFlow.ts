import { scriptLang } from "@/components/ui/richText";

export type Piece =
    | { t: "text"; text: string }
    | { t: "br" }
    | { t: "gap"; i: number; before: string; after: string };
export type Group = { marker?: string; lang?: "zh-CN" | "ja"; pieces: Piece[] };

const GAP = "\u0000";
const MARKER = /^((?:[-•*]|\d+[.)]))\s+/;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/u;
const OPEN = "“„‘«(（[「『\"'";
const CLOSE = /^[，。、！？；：,.!?;:)）\]”’»」』"']+/u;
const MAX_PAIR_EM = 9;
const MAX_WORD = 12;

/** How wide a gap must be for its expected answer, in em: a CJK character is 1, other letters 0.6, never under 3.5. */
export function gapWidthEm(answer: string): number {
    const em = [...answer].reduce((n, c) => n + (CJK.test(c) ? 1 : 0.6), 0);
    return Math.max(3.5, Math.round(em * 100) / 100);
}

/** The tail of the text that must not be separated from the gap that follows (the short word before it, or one CJK character, with an opening quote). */
function tailBefore(text: string): string {
    const m = text.match(/(\S*)(\s*)$/u)!;
    const [token, ws] = [m[1], m[2]];
    if (!token) return "";
    if (CJK.test(token)) {
        if (ws) return "";
        const chars = [...token];
        const last = chars[chars.length - 1];
        if (!CJK.test(last)) return OPEN.includes(last) ? last : "";   // a comma or full stop before the gap: the break after it is natural
        let tail = last;
        for (let k = chars.length - 2; k >= 0 && OPEN.includes(chars[k]); k--) tail = chars[k] + tail;
        return tail;
    }
    return [...token].length <= MAX_WORD ? token + ws : "";
}

/** Rows of the stored text (segments around the gaps) into groups: a list item with its hanging marker, or a run of lines; a blank line starts a
 *  new group, a new marker too; a single line break is kept. Each gap carries the pieces that must stay on its line (EX-20). `widths` are in em. */
export function blankFlow(segments: string[], widths: number[]): Group[] {
    const text = segments.join(GAP).replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
    const groups: Group[] = [];
    let cur: Group | null = null;
    let lastBlank = true;
    let gapNo = 0;
    for (const raw of text.split("\n")) {
        const line = raw.trim();
        if (!line) { lastBlank = true; cur = null; continue; }
        const marker = line.match(MARKER);
        if (marker || !cur || lastBlank) {
            cur = { marker: marker?.[1], pieces: [] };
            groups.push(cur);
        } else cur.pieces.push({ t: "br" });
        lastBlank = false;
        const body = marker ? line.slice(marker[0].length) : line;
        const parts = body.split(GAP);
        parts.forEach((part, k) => {
            let head = part;
            if (k > 0) {
                const i = gapNo++;
                const wide = (widths[i] ?? 0) > MAX_PAIR_EM;
                const prev = cur!.pieces[cur!.pieces.length - 1];
                let before = "";
                if (!wide && prev?.t === "text") {
                    before = tailBefore(prev.text);
                    if (before) prev.text = prev.text.slice(0, prev.text.length - before.length);
                }
                const after = wide ? "" : (head.match(CLOSE)?.[0] ?? "");
                head = head.slice(after.length);
                cur!.pieces.push({ t: "gap", i, before, after });
            }
            if (head) cur!.pieces.push({ t: "text", text: head });
        });
    }
    for (const g of groups) g.lang = scriptLang(g.pieces.map((p) => (p.t === "text" ? p.text : p.t === "gap" ? p.before + p.after : " ")).join(""));
    return groups;
}
