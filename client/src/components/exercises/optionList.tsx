"use client";

import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { scriptLang } from "@/components/ui/richText";

/** Quizz and true/false: one full-width row per option (52 px, a visible mark), radio shape for one answer, checkbox shape for several.
 *  Once `correct` is given (the answer is final) every row says what it was: right, wrong, or the right one that was missed. */
export default function OptionList({ options, selected, onToggle, multiple = false, correct, variant = "list", label }: {
    options: string[]; selected: number[]; onToggle: (i: number) => void; multiple?: boolean; correct?: number[]; variant?: "list" | "pair"; label?: string;
}) {
    const t = useTranslations("exercises");
    const done = correct !== undefined;
    return (
        <div role={multiple ? "group" : "radiogroup"} aria-label={label} className={variant === "pair" ? "tf" : "opts"}>
            {options.map((option, i) => {
                const picked = selected.includes(i);
                const right = !!correct?.includes(i);
                const v = !done ? undefined : picked ? (right ? "ok" : "ko") : right ? "miss" : undefined;
                return (
                    <button
                        type="button" key={i} role={multiple ? "checkbox" : "radio"} aria-checked={picked} disabled={done}
                        data-v={v} lang={scriptLang(option)} className={`opt ${multiple ? "multi" : ""}`} onClick={() => onToggle(i)}
                    >
                        <span className="mk" aria-hidden>{v === "ko" ? <X size={14} strokeWidth={3} /> : <Check size={14} strokeWidth={3} />}</span>
                        <span>{option}</span>
                        {v === "ok" || v === "miss" ? <span className="tag">{t("optionCorrect")}</span> : v === "ko" ? <span className="tag">{t("optionWrong")}</span> : null}
                    </button>
                );
            })}
        </div>
    );
}
