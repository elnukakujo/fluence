"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Lightbulb } from "lucide-react";
import { useTranslations } from "next-intl";
import type { HintType } from "@/utils/cardHints";
import { HINT_KEY } from "./hintMenu";

export type TrayRow = { type: HintType; value: ReactNode; lang?: string; /** exercise: the kind whose gain this hint lowers, said under the value ("Vocabulary hint used: gain reduced"). */ note?: string; /** A long hint (the grammar sheet) is not shown here: this opens it. */ onAction?: () => void };

/** RC-25: what the hints taken say, inside the card between the prompt and the answer area, in the order taken. Hiding is free and refunds nothing. Never holds anything long:
 *  the grammar sheet is a compact line plus "Read the full sheet". */
export default function HintTray({ rows, newest }: { rows: TrayRow[]; newest?: HintType }) {
    const t = useTranslations("elements");
    const [open, setOpen] = useState(true);
    const fresh = useRef<HTMLLIElement>(null);
    useEffect(() => { fresh.current?.scrollIntoView?.({ block: "nearest" }); }, [newest]);     // the new row stays in view on a phone with the keyboard open
    if (rows.length === 0) return null;
    const label = (r: TrayRow) => t(`hintType${HINT_KEY[r.type]}`);
    return (
        <section aria-label={t("hintTrayTitle")} className="mt-2 w-full overflow-hidden rounded-xl border border-l-4 border-border border-l-accent bg-accent-soft/70 text-left">
            <header className="flex min-h-9 items-center gap-2 pl-3 pr-1">
                <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[0.6875rem] font-bold uppercase tracking-wider text-accent-text">
                    <Lightbulb size={14} aria-hidden />{t("hintTrayTitle")}
                    <span className="truncate font-medium normal-case tracking-normal text-foreground">· {t("hintTrayUsed", { count: rows.length })}{!open && ` · ${rows.map(label).join(" · ")}`}</span>
                </span>
                <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2.5 text-[0.8125rem] font-semibold text-accent-text hover:bg-accent-soft" aria-expanded={open} aria-controls="hint-tray-list" title={t("hintTrayFree")} onClick={() => setOpen(!open)}>
                    {open ? t("hintTrayHide") : t("hintTrayShow")}
                </button>
            </header>
            {open && (
                <ol id="hint-tray-list" className="m-0 flex list-none flex-col gap-2 px-3 pb-2.5">
                    {rows.map((r, i) => (
                        <li key={r.type} ref={r.type === newest ? fresh : undefined} data-new={r.type === newest ? "" : undefined} className={`grid grid-cols-[18px_1fr] items-baseline gap-x-1.5 text-[0.9375rem] leading-snug sm:grid-cols-[18px_96px_1fr] ${r.type === newest ? "hint-new" : ""}`}>
                            <span aria-hidden className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border border-current text-[0.6875rem] font-bold text-accent-text">{i + 1}</span>
                            <span className="col-start-2 text-xs font-semibold text-accent-text sm:col-start-auto">{label(r)}</span>
                            <span lang={r.lang} className="col-start-2 min-w-0 break-words text-foreground sm:col-start-auto">
                                {r.value}
                                {r.note && <span className="mt-0.5 flex items-center gap-1 text-xs text-muted"><Lightbulb size={12} aria-hidden />{r.note}</span>}
                                {r.onAction && <button type="button" className="mt-1 flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[0.8125rem] font-semibold hover:bg-accent-soft" onClick={r.onAction}><BookOpen size={16} aria-hidden />{t("hintReadSheet")}</button>}
                            </span>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}
