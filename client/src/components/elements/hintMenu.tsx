"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { BookOpen, Check, Languages, Library, Lightbulb, PenLine, Quote, Shapes, Tag, Type, Volume2, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { EXERCISE_HINT_KIND, HINT_CAPS, type HintType } from "@/utils/cardHints";

/** The best grade left after `count` hints, as the name of a recall grade (the caps are shared: 1 / 0.75 / 0.5; the last cap holds for every further hint). */
export const bestGradeKey = (count: number) => (["easy", "good", "hard"] as const)[Math.min(count, HINT_CAPS.length - 1)];

/** Menu name of each hint type (messages `elements.hintType<Name>` and `...Desc`). */
export const HINT_KEY: Record<HintType, string> = {
    shape: "Shape", phonetic: "Phonetic", example: "Example", wordType: "WordType", strokes: "Strokes", shapeMeaning: "ShapeMeaning",
    grammar: "Grammar", relatedVocabulary: "RelatedVocabulary", relatedCharacters: "RelatedCharacters",
};
export const KIND_KEY = { vocabulary: "Vocabulary", grammar: "Grammar", calligraphy: "Calligraphy" } as const;
const ICON: Record<HintType, LucideIcon> = { shape: Type, phonetic: Volume2, example: Quote, wordType: Tag, strokes: PenLine, shapeMeaning: Languages, grammar: BookOpen, relatedVocabulary: Library, relatedCharacters: Shapes };

/** One pip per hint type offered: filled = taken. Shape (filled or ring) carries the count, colour the best grade (green Good, amber Hard): never colour alone. Width is constant. */
function HintPips({ total, count, scope }: { total: number; count: number; scope: HintScope }) {
    const tone = count === 0 ? "text-muted" : scope === "exercise" ? "text-accent-text" : count === 1 ? "text-success-text" : "text-warning";   // an exercise has no best grade: one colour
    return (
        <span className="inline-flex items-center gap-1" aria-hidden>
            {Array.from({ length: total }, (_, i) => (
                <span key={i} data-pip={i < count ? "filled" : "empty"} className={`h-3 w-3 rounded-full border-2 border-current ${i < count ? `bg-current ${tone}` : "text-muted"}`} />
            ))}
        </span>
    );
}

/** `card`: a hint lowers the best grade of the card's answered skill (the server applies it); `exercise`: it lowers the gain of the elements of its own kind only. */
export type HintScope = "card" | "exercise";

/** RC-25: THE hint control, the same on a vocabulary card, a calligraphy card and an exercise: the learner picks which hint to take. An action menu (popover from 640 px, bottom sheet below),
 *  not a choice, so not `ClassicSelectMenu` (ui-components.md). `count` = hints counted for the grade (may exceed `taken`: an assisted answer). Absent when nothing is on offer. */
export default function HintMenu({ options, taken, count, onPick, lastTaken, scope = "card" }: { options: { type: HintType }[]; taken: HintType[]; count: number; onPick: (type: HintType) => void; lastTaken?: HintType; scope?: HintScope }) {
    const t = useTranslations("elements");
    const tUi = useTranslations("ui");
    const [open, setOpen] = useState(false);
    const btn = useRef<HTMLButtonElement>(null);
    const items = useRef<(HTMLButtonElement | null)[]>([]);
    const root = useRef<HTMLDivElement>(null);
    const titleId = useId(), ruleId = useId();
    const firstFree = Math.max(0, options.findIndex((o) => !taken.includes(o.type)));
    useEffect(() => { if (open) items.current[firstFree]?.focus(); }, [open]);     // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (!open) return;
        const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
        document.addEventListener("mousedown", away);
        return () => document.removeEventListener("mousedown", away);
    }, [open]);
    if (options.length === 0) return null;

    const grade = (n: number) => tUi(bestGradeKey(n));
    const kindsOf = (types: HintType[]) => [...new Set(types.map((x) => t(`hintKind${KIND_KEY[EXERCISE_HINT_KIND[x as keyof typeof EXERCISE_HINT_KIND]]}`)))].join(", ");
    const ex = scope === "exercise";
    const used = ex ? (taken.length === 0 ? t("hintUsedNoneKind") : t("hintUsedKind", { count: taken.length, kinds: kindsOf(taken) }))
        : count === 0 ? t("hintUsedNone", { grade: grade(0) }) : t("hintUsed", { count, grade: grade(count) });
    const close = (refocus = true) => { setOpen(false); if (refocus) btn.current?.focus(); };
    const onKey = (e: KeyboardEvent) => {
        const i = items.current.findIndex((el) => el === document.activeElement), n = options.length;
        const go = (k: number) => { e.preventDefault(); items.current[(k + n) % n]?.focus(); };
        if (e.key === "ArrowDown") go(i + 1);
        else if (e.key === "ArrowUp") go(i - 1);
        else if (e.key === "Home") go(0);
        else if (e.key === "End") go(n - 1);
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
        else if (e.key === "Tab") close(false);
    };
    return (
        <div ref={root} className="relative inline-block">
            <button ref={btn} type="button" className="btn btn-secondary h-11 min-h-11 inline-flex items-center gap-2" aria-haspopup="menu" aria-expanded={open} title={used}
                aria-label={`${t("hintButton")}, ${used}`} onClick={() => setOpen(!open)}
                onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}>
                <Lightbulb size={16} aria-hidden />
                <span aria-hidden>{t("hintButton")}</span>
                <HintPips total={options.length} count={Math.min(count, options.length)} scope={scope} />
            </button>
            <span role="status" className="sr-only">{lastTaken ? (ex ? t("hintLiveKind", { label: t(`hintType${HINT_KEY[lastTaken]}`), kinds: kindsOf(taken) }) : t("hintLive", { label: t(`hintType${HINT_KEY[lastTaken]}`), count, grade: grade(count) })) : ""}</span>
            {open && (
                <>
                    <div className="fixed inset-0 z-[var(--z-overlay)] bg-black/50 sm:hidden" onClick={() => close()} aria-hidden />
                    <div className="fixed inset-x-0 bottom-0 z-[var(--z-overlay)] rounded-t-2xl border border-border bg-surface p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:z-[var(--z-pop)] sm:mt-1.5 sm:w-[348px] sm:rounded-2xl sm:p-1.5">
                        <div className="px-2.5 pb-2 pt-1.5">
                            <span id={titleId} className="block font-semibold">{t("hintMenuTitle")}</span>
                            <span id={ruleId} className="mt-0.5 block text-xs text-muted">{ex ? t("hintMenuRuleKind") : count >= 2 ? t("hintMenuCapped", { grade: grade(count) }) : t("hintMenuRule")}</span>
                        </div>
                        <div role="menu" aria-labelledby={titleId} aria-describedby={ruleId} className="flex flex-col gap-0.5" onKeyDown={onKey}>
                            {options.map((o, i) => {
                                const done = taken.includes(o.type), Icon = ICON[o.type], k = HINT_KEY[o.type];
                                return (
                                    <button key={o.type} ref={(el) => { items.current[i] = el; }} type="button" role="menuitem" tabIndex={i === firstFree ? 0 : -1}
                                        className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left hover:bg-accent-soft sm:min-h-[52px] ${done ? "bg-accent-soft/60" : ""}`}
                                        onClick={() => { onPick(o.type); close(); }}>
                                        <Icon size={20} className="shrink-0 text-accent-text" aria-hidden />
                                        <span className="flex min-w-0 flex-1 flex-col"><span className="font-medium">{t(`hintType${k}`)}</span><span className="text-xs text-muted">{t(`hintType${k}Desc`)}</span></span>
                                        {done
                                            ? <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-success-text"><Check size={16} aria-hidden />{t("hintShown")}</span>
                                            : <span className="whitespace-nowrap rounded-full border border-border px-2 text-xs leading-[22px] text-muted">{ex ? t("hintCostKind", { kind: t(`hintKind${KIND_KEY[EXERCISE_HINT_KIND[o.type as keyof typeof EXERCISE_HINT_KIND]]}`) }) : t("hintCostBest", { grade: grade(count + 1) })}</span>}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
