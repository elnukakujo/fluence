"use client";

import type { FormEventHandler, ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowDownUp, BookOpen, CircleDot, Headphones, Languages, Link2, ListChecks, MessageCircleQuestion, MessagesSquare, Mic, PenLine, TextCursorInput, ToggleLeft, type LucideIcon } from "lucide-react";
import RichText from "@/components/ui/richText";
import { exerciseTypeInfo } from "./exerciseTypes";

const ICONS: Record<string, LucideIcon> = {
    translate: Languages, answering: MessageCircleQuestion, essay: PenLine, speaking: Mic, conversation: MessagesSquare, organize: ArrowDownUp,
    type_in_the_blank: TextCursorInput, select_in_the_blank: ListChecks, matching: Link2, true_false: ToggleLeft, quizz: CircleDot, reading: BookOpen, dictation: Headphones,
};
const MAX_ATTEMPTS = 3;

/** The one shell of every exercise, in practice and in review: a head strip (kind badge, attempt dots), the body, and (below a dashed rule)
 *  the work area. Runners compose `Prompt`, `Support`, media, the hint slot and `Work` inside it; the result is a `FeedbackPanel` strip. */
export default function ExerciseCard({ type, attempts, onSubmit, children }: { type: string; attempts?: number; onSubmit?: FormEventHandler<HTMLFormElement>; children: ReactNode }) {
    const t = useTranslations("exercises");
    const info = exerciseTypeInfo(type);
    const Icon = ICONS[type];
    const inner = (
        <>
            <div className="xc-head">
                <span className="badge">{Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}{info ? t(info.i18nKey) : type}</span>
                {attempts !== undefined && (
                    <span className="end">
                        <span className="pips" role="img" aria-label={t("attemptsLabel", { used: Math.min(attempts, MAX_ATTEMPTS), max: MAX_ATTEMPTS })}>
                            {Array.from({ length: MAX_ATTEMPTS }, (_, i) => <i key={i} className={i < attempts ? "on" : ""} />)}
                        </span>
                    </span>
                )}
            </div>
            <div className="xc-body">{children}</div>
        </>
    );
    return onSubmit ? <form className="xc" onSubmit={onSubmit}>{inner}</form> : <div className="xc">{inner}</div>;
}

/** The question: a small label and the prompt in the serif / CJK face, as stored Markdown text. */
export function Prompt({ label, text }: { label: string; text?: string | null }) {
    if (!text?.trim()) return null;
    return <section><p className="lbl">{label}</p><RichText className="xc-q">{text}</RichText></section>;
}

/** The text support: a quiet inset, never collapsed (the answer often lives in it). Nothing for blank text. */
export function Support({ label, children }: { label: string; children?: string | null }) {
    if (!children?.trim()) return null;
    return <section className="xc-support"><p className="lbl">{label}</p><RichText>{children}</RichText></section>;
}

/** The interaction area under the dashed rule. */
export function Work({ children }: { children: ReactNode }) {
    return <div className="xc-work">{children}</div>;
}
