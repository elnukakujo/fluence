"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AlertCircle, ArrowDown, ArrowRight, ArrowUp, BookOpen, ChevronUp, Lightbulb, Library, Shapes, X } from "lucide-react";
import { FormActions } from "@/components/elements/formParts";
import { scoreWhy, type WhyFacts } from "@/utils/scoreWhy";
import type { ScorePart } from "@/api/process";

/** What the answer did, for the strip over Next. `state` defaults to `ready`; `mean` = an exercise (its number is the mean of the elements it credited, RC-27).
 *  `hintCapped`: a hint really lowered the gain (the strip's bulb); `parts` = one entry per credited element, with its own note; `hintCount` = a card's hints. */
export type ActionResult = {
    state?: "loading" | "ready" | "failed"; before: number; after: number; level: string; levelUp: boolean; capped?: boolean;
    hintCapped?: boolean; hintCount?: number; parts?: ScorePart[]; mean?: boolean; why?: WhyFacts; passed?: boolean; noScore?: boolean; notes?: Record<string, { note: string; quote: string | null; by: "rule" | "ai" }>;
};

const SLOW_MS = 6000;     // TODO(owner): after this long the loading text says "still"
const KIND_ICON = { vocabulary: Library, grammar: BookOpen, calligraphy: Shapes } as const;
const KIND_KEY = { vocabulary: "Vocabulary", grammar: "Grammar", calligraphy: "Calligraphy" } as const;
const crossedUp = (p: ScorePart) => p.level_after !== p.level_before && p.level_after !== "learning";
const VERDICTS = [["used_well", "groupUsedWell"], ["used_wrong", "groupUsedWrong"], ["not_used", "groupNotUsed"]] as const;
const verdictOf = (p: ScorePart) => p.verdict ?? "used_well";

/** The review's action bar (RC-27): the same bar as the element forms' Save (`FormActions`), stuck to the bottom of the screen so the thumb never moves.
 *  Before the card is graded it holds the grading controls (children); afterwards one row: what the answer did on the left (loading, failed or the result), Next on the right. Enter or Space also moves on.
 *  The strip's height is fixed in every state so Next never moves. Next stays enabled while the score loads. */
export default function ActionBar({ phase, onNext, result, children, nextLabel }: { phase: "grade" | "next"; onNext?: () => void; result?: ActionResult | null; children?: ReactNode; nextLabel?: string }) {
    const t = useTranslations("elements");
    const tLevel = useTranslations("home.level");
    const [open, setOpen] = useState(false);
    const [slow, setSlow] = useState(false);
    const toggle = useRef<HTMLButtonElement>(null);
    const panelId = useId();
    const state = result?.state ?? "ready";
    useEffect(() => {
        if (phase !== "next" || !onNext) return;
        const onKey = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (e.key !== "Enter" && e.key !== " ") return;
            if (e.ctrlKey || e.metaKey || e.altKey || el?.closest?.("input, textarea, select, button, a, [contenteditable]")) return;   // a focused control keeps its own Enter / Space
            e.preventDefault();
            onNext();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [phase, onNext]);
    useEffect(() => {
        setSlow(false);
        if (state !== "loading") return;
        const id = setTimeout(() => setSlow(true), SLOW_MS);
        return () => clearTimeout(id);
    }, [state]);
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); toggle.current?.focus(); } };
        document.addEventListener("keydown", onKey, true);
        return () => document.removeEventListener("keydown", onKey, true);
    }, [open]);
    if (phase === "grade") return <FormActions wide aboveNav testId="action-bar">{children}</FormActions>;

    const next = children ?? <button type="button" className="btn btn-primary min-h-11 inline-flex items-center gap-2 px-6" onClick={onNext} autoFocus>{nextLabel ?? t("nextButton")}<ArrowRight size={16} aria-hidden /></button>;
    const frame = (inner: ReactNode, props: Record<string, string> = {}) => <span data-testid="result-strip" className="flex h-11 min-w-0 flex-col justify-center" {...props}>{inner}</span>;
    let strip: ReactNode, panel: ReactNode = null;

    if (state === "loading") {
        strip = frame(<><span>{slow ? t("scoreUpdatingSlow") : t("scoreUpdating")}</span><span className="score-skeleton mt-1" aria-hidden /></>, { role: "status", "aria-busy": "true", "aria-live": "polite" });
    } else if (state === "failed") {
        strip = frame(<><span className="flex items-center gap-1.5 font-medium text-danger"><AlertCircle size={16} aria-hidden />{t("scoreFailed")}</span><span className="truncate text-xs">{t("scoreFailedHint")}</span></>, { role: "status", "aria-live": "polite" });
    } else if (result?.noScore) {      // D6: linked to no element, nothing moved: a plain status, no panel
        strip = frame(<><span className="font-medium">{t("noScoreStrip")}</span><span className="truncate text-xs">{t("noScoreStrip2")}</span></>, { role: "status", "aria-live": "polite" });
    } else if (!result) {
        strip = frame(<span className="sr-only">{t("answerSaved")}</span>, { "aria-live": "polite" });
    } else {
        const parts = result.parts ?? [];
        const legacy = !!result.mean && parts.length === 0;
        const moved = (p: ScorePart) => Math.round(p.after) - Math.round(p.before);
        const up = parts.filter((p) => moved(p) > 0).length, down = parts.filter((p) => moved(p) < 0).length;
        const delta = result.mean ? up - down : Math.round(result.after) - Math.round(result.before);    // the strip's tone: what most elements did
        const counts = Object.fromEntries(VERDICTS.map(([v]) => [v, parts.filter((p) => verdictOf(p) === v).length]));
        const line1 = result.mean && !legacy ? (up + down === 0 ? t("resultNone") : [up > 0 && t("resultUp", { n: up }), down > 0 && t("resultDown", { n: down })].filter(Boolean).join(" · "))
            : result.capped ? t("dailyLimit") : delta > 0 ? t("resultGain", { n: delta }) : delta < 0 ? t("resultLoss", { n: -delta }) : t("resultSame");
        const line2 = !result.mean ? t("resultScore", { before: Math.round(result.before), after: Math.round(result.after), level: tLevel(result.level) })
            : legacy ? t("detailsLegacyTitle") : t("resultCounts", { outcome: result.passed === false ? t("resultFailed") : t("resultPassed"), well: counts.used_well, wrong: counts.used_wrong, none: counts.not_used });
        const bulb = result.hintCapped && <Lightbulb size={14} className="ml-1.5 inline shrink-0 text-muted" aria-hidden />;
        const hintText = result.hintCapped ? (result.mean ? [...new Set(parts.filter((p) => p.hint_capped).map((p) => t(`hintNote${KIND_KEY[p.kind]}`)))].join(". ") : t("hintNoteCard", { count: result.hintCount ?? 1 })) : "";
        const tone = result.capped && !result.mean ? "text-foreground" : result.mean && down > 0 && up > 0 ? "text-foreground" : delta > 0 ? "text-success-text" : delta < 0 ? "text-danger" : "text-foreground";
        const body = (
            <>
                <span className={`flex items-center font-medium ${tone}`}>
                    {result.mean && !legacy && up + down > 0 && (down === 0 ? <ArrowUp size={14} className="mr-1 shrink-0" aria-hidden /> : up === 0 ? <ArrowDown size={14} className="mr-1 shrink-0" aria-hidden /> : null)}
                    <span className="truncate">{line1}</span>
                    {result.levelUp && <span className="pulse-once ml-2 inline-flex shrink-0 items-center gap-1 text-success-text" data-testid="level-up"><ArrowUp size={14} aria-hidden />{t("levelUp")}</span>}
                    {bulb}
                </span>
                <span className="truncate text-xs tabular-nums">{line2}</span>
                {hintText && <span className="sr-only">{hintText}</span>}
            </>
        );
        if (result.mean && !legacy) {
            strip = (
                <button ref={toggle} type="button" data-testid="result-strip" aria-live="polite" aria-expanded={open} aria-controls={panelId} title={t("resultDetailsShow")}
                    className="flex h-11 min-w-0 items-center gap-1.5 rounded-lg text-left hover:bg-accent-soft/60" onClick={() => setOpen(!open)}>
                    <span className="flex min-w-0 flex-col justify-center">{body}</span><ChevronUp size={16} aria-hidden className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
                </button>
            );
            if (open) {
                const kinds = [...new Set(parts.filter((p) => p.hint_capped).map((p) => t(`hintKind${KIND_KEY[p.kind]}`)))].join(", ");
                const why = scoreWhy({ ...result.why, hintKinds: parts.filter((p) => p.hint_capped).map((p) => p.kind) });
                panel = (
                    <div id={panelId} role="region" aria-label={t("detailsTitle")} data-testid="score-details"
                        className="absolute inset-x-2 bottom-full mb-2 max-h-[min(62vh,360px)] overflow-y-auto rounded-xl border border-border bg-surface p-3 text-sm text-foreground shadow-lg">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="font-semibold">{t("detailsTitle")}</h3>
                            <button type="button" className="btn btn-secondary !p-2 min-h-11 min-w-11" aria-label={t("detailsClose")} onClick={() => { setOpen(false); toggle.current?.focus(); }}><X size={16} aria-hidden /></button>
                        </div>
                        <p className="m-0 mt-1 flex flex-col gap-1">
                            <span>{t(result.passed === false ? "whyFailed" : "whyPassed")}</span>
                            {why.filter((l) => l.key !== "whyRule").map((l) => <span key={l.key}>{t(l.key, l.key === "whyHintKinds" ? { kinds } : l.values)}</span>)}
                        </p>
                        {VERDICTS.map(([v, groupKey]) => {
                            const rows = parts.filter((p) => verdictOf(p) === v);
                            return rows.length > 0 && (
                                <section key={v} data-testid={`group-${v}`} className="mt-3">
                                    <h4 className="m-0 text-xs font-semibold uppercase tracking-wide text-muted">{t(groupKey)} · {rows.length}</h4>
                                    <ul className="m-0 mt-1 flex list-none flex-col gap-2 p-0">
                                        {rows.map((p) => {
                                            const Icon = KIND_ICON[p.kind], d = moved(p), note = result.notes?.[p.element_id];
                                            return (
                                                <li key={p.element_id} data-testid="score-part" className="flex flex-col gap-0.5 rounded-lg border border-border px-2.5 py-1.5">
                                                    <span className="flex items-center gap-2"><Icon size={16} className="shrink-0 text-accent-text" aria-hidden /><span className="min-w-0 flex-1 truncate font-medium" lang={undefined}>{p.label}</span>
                                                        <span className="shrink-0 tabular-nums">{Math.round(p.before)} → {Math.round(p.after)} · {tLevel(p.level_after)}</span>
                                                        <span className={`inline-flex shrink-0 items-center tabular-nums ${d > 0 ? "text-success-text" : d < 0 ? "text-danger" : "text-muted"}`}>{d > 0 ? <ArrowUp size={14} aria-hidden /> : d < 0 ? <ArrowDown size={14} aria-hidden /> : null}{d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "0"}</span></span>
                                                    {(crossedUp(p) || p.capped || p.hint_capped || p.small_step || p.combined || note) && (
                                                        <span className="flex flex-wrap items-center gap-x-3 pl-6 text-xs text-muted">
                                                            {crossedUp(p) && <span className="inline-flex items-center gap-1 text-success-text"><ArrowUp size={12} aria-hidden />{t("levelUp")}</span>}
                                                            {p.capped && <span>{t("dailyLimit")}</span>}
                                                            {p.small_step && <span>{t(v === "not_used" ? "smallNotUsed" : "smallUsedWrong")}</span>}
                                                            {p.hint_capped && <span data-testid="hint-note" className="inline-flex items-center gap-1"><Lightbulb size={12} aria-hidden />{t(`hintNote${KIND_KEY[p.kind]}`)}</span>}
                                                            {p.combined && <span className="tabular-nums">{t("wholeVocabulary", { before: Math.round(p.combined.before), after: Math.round(p.combined.after) })}</span>}
                                                            {note && <span>{note.note}{note.quote && <> “<span lang={undefined}>{note.quote}</span>”</>} · {t(note.by === "ai" ? "checkedByAi" : "checkedByRule")}</span>}
                                                        </span>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </section>
                            );
                        })}
                        <p className="m-0 mt-3 text-xs text-muted">{t("detailsFooter")}</p>
                    </div>
                );
            }
        } else strip = <span data-testid="result-strip" aria-live="polite" className="flex h-11 min-w-0 flex-col justify-center">{body}</span>;
    }
    return <FormActions note={strip} above={panel} aboveNav testId="action-bar">{next}</FormActions>;
}
