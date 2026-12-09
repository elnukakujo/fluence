"use client";

import type { ReactNode } from "react";
import { scriptLang } from "@/components/ui/richText";

/** The one layout of spoken lines (reading, conversation, dictation): the speaker, a soft bubble per line (the learner's own in the olive tint),
 *  the line's controls at the right (44 px), the translation in italic under it. Without a speaker the first column goes. */
export function DialogList({ children }: { children: ReactNode }) {
    return <ol className="dl">{children}</ol>;
}

export function DialogLine({ who, text, me = false, controls, translation }: { who?: string; text: string; me?: boolean; controls?: ReactNode; translation?: string | null }) {
    return (
        <li className={`${me ? "me" : ""} ${who ? "" : "solo"}`.trim()}>
            {who && <span className="who">{who}</span>}
            <div className="say" lang={scriptLang(text)}>{text}</div>
            {controls && <div className="flex items-start gap-2">{controls}</div>}
            {translation && <p className="tr">{translation}</p>}
        </li>
    );
}
