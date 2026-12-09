"use client";

import { Fragment, type ReactNode } from "react";
import { blankFlow, gapWidthEm, type Piece } from "./blankFlow";

/** The text of a blank exercise as flowing paragraphs, a gap being an inline-block on the baseline (EX-20). `renderGap(i, widthEm)` draws the
 *  gap itself (an input to type in, a button to fill); `answers` give the width each gap needs. No rule is drawn for a line break. */
export default function BlankText({ segments, answers, renderGap }: { segments: string[]; answers: string[]; renderGap: (i: number, widthEm: number) => ReactNode }) {
    const groups = blankFlow(segments, answers.map(gapWidthEm));
    const draw = (p: Piece, k: number) => {
        if (p.t === "text") return <Fragment key={k}>{p.text}</Fragment>;
        if (p.t === "br") return <br key={k} />;
        const gap = renderGap(p.i, gapWidthEm(answers[p.i] ?? ""));
        return p.before || p.after ? <span key={k} className="nb">{p.before}{gap}{p.after}</span> : <Fragment key={k}>{gap}</Fragment>;
    };
    return (
        <div className="bf">
            {groups.map((g, gi) => {
                const para = <p lang={g.lang}>{g.pieces.map(draw)}</p>;
                return g.marker ? <div key={gi} className="ln"><b>{/^\d/.test(g.marker) ? g.marker : "•"}</b>{para}</div> : <Fragment key={gi}>{para}</Fragment>;
            })}
        </div>
    );
}
