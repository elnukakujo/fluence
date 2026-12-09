"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type DailyStats from "@/interface/dataCollection/DailyStats";
import ClassicSelectMenu from "@/components/ui/selectMenu/classicSelectMenu";
import { ROLLING, addDays, bounds, chunkWeeks, isYear, keyOf, parseKey, weeksOf, yearsOf } from "./heatmapPeriod";

// Upper edges of bands 1..3 (band 4 is everything above). The server sends them relative to the learner's own median busy day (DM-47).
export const DEFAULT_BANDS = [4, 14, 29];

const level = (n: number, b: number[]) => (n <= 0 ? 0 : n <= b[0] ? 1 : n <= b[1] ? 2 : n <= b[2] ? 3 : 4);
const bandLabels = (b: number[]) => [`1–${b[0]}`, `${b[0] + 1}–${b[1]}`, `${b[1] + 1}–${b[2]}`, `${b[2] + 1}+`];
const duration = (ms: number) => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };

type Day = { n: number; c: number; ms: number };

/** `today` is the server's day (the one the streak counts); the browser's clock is only the fallback for a missing value. */
export default function PracticeHeatmap({ history, bands = DEFAULT_BANDS, weekDelta, today: todayKey }: { history: DailyStats[]; bands?: number[]; weekDelta?: number; today?: string }) {
    const t = useTranslations("language");
    const locale = useLocale();
    const [period, setPeriod] = useState("6m");
    const [offset, setOffset] = useState(0);
    const [sel, setSel] = useState<string | null>(null);
    const [width, setWidth] = useState(300);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = box.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const today = useMemo(() => (todayKey ? parseKey(todayKey) : parseKey(keyOf(new Date()))), [todayKey]);
    const byDate = useMemo(() => {
        const m = new Map<string, Day>();   // one DailyStats row per language per day: summed into one bucket per date
        for (const e of history) {
            const k = e.created_at.slice(0, 10), d = m.get(k) ?? { n: 0, c: 0, ms: 0 };
            m.set(k, { n: d.n + e.items_reviewed, c: d.c + e.items_correct, ms: d.ms + e.time_studied_ms });
        }
        return m;
    }, [history]);
    const first = useMemo(() => { const ks = [...byDate.keys()].sort(); return ks.length ? parseKey(ks[0]) : today; }, [byDate, today]);

    const bd = bounds(first, period, offset, today);
    const { rows, per, gap, labelWidth } = chunkWeeks(weeksOf(bd.start, bd.end), width);
    const startKey = keyOf(bd.start), endKey = keyOf(bd.end);
    let total = 0, days = 0;
    for (const [k, d] of byDate) if (k >= startKey && k <= endKey) { total += d.n; days++; }

    const fmt = (o: Intl.DateTimeFormatOptions, d: Date) => d.toLocaleDateString(locale, o);
    const dayText = (k: string) => fmt({ weekday: "long", month: "long", day: "numeric", year: "numeric" }, parseKey(k));
    const dayStats = (d?: Day) => (d ? `${t("dayReviewed", { n: d.n, c: d.c })} · ${t("dayStudied", { time: duration(d.ms) })}` : t("dayNone"));
    const periodLabel = (p: string) => (isYear(p) ? p : t(`period${p}` as "period3m"));
    const years = yearsOf(first, today);
    const stop = sel && sel >= startKey && sel <= endKey ? sel : endKey;

    const choose = (p: string) => { setPeriod(p); setOffset(0); setSel(null); };
    const move = (k: string, n: number) => {
        const next = keyOf(addDays(parseKey(k), n));
        if (next < startKey || next > endKey) return;
        setSel(next);
        box.current?.querySelector<HTMLElement>(`[data-k="${next}"]`)?.focus();
    };
    const onKey = (e: React.KeyboardEvent) => {
        const k = (e.target as HTMLElement).dataset.k;
        const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
        if (!k || (step === undefined && e.key !== "Home" && e.key !== "End")) return;
        e.preventDefault();
        if (step !== undefined) return move(k, step);
        const ends = e.key === "Home" ? startKey : endKey;
        setSel(ends);
        box.current?.querySelector<HTMLElement>(`[data-k="${ends}"]`)?.focus();
    };
    // A finger dragged over the grid reads the days it crosses (touch-action: pan-y leaves the horizontal drag to us).
    const onTouchDrag = (e: React.PointerEvent) => {
        if (e.pointerType !== "touch") return;
        const k = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset?.k;
        if (k) setSel(k);
    };

    const range = `${fmt({ month: "short", day: "numeric", year: "numeric" }, bd.start)} – ${fmt({ month: "short", day: "numeric", year: "numeric" }, bd.end)}`;
    const options = [...ROLLING, ...years];

    return (
        <section className="card hm">
            <div className="flex flex-col gap-0.5">
                <h2 className="section-title">{t("practiceHistory")}</h2>
                <span className="text-xs text-muted">
                    {t("recentActivity")}
                    {weekDelta !== undefined && ` · ${t("weekDelta", { delta: `${weekDelta > 0 ? "+" : ""}${weekDelta}` })}`}
                </span>
            </div>
            <ClassicSelectMenu
                ariaLabel={t("periodLabel")}
                className="w-full"
                options={options}
                groups={[{ label: t("periodRolling"), options: [...ROLLING] }, { label: t("periodYears"), options: years }]}
                selectedOption={period}
                onChange={(v) => choose(v as string)}
                optionLabel={periodLabel}
            />
            <div className="hm-range">
                <div className="flex min-w-0 flex-col items-start">
                    <span>{range}</span>
                    {offset > 0 && <button type="button" className="hm-link" onClick={() => { setOffset(0); setSel(null); }}>{t("periodToday")}</button>}
                </div>
                <div className="flex flex-none gap-2">
                    <button type="button" className="hm-step" aria-label={t("periodPrev")} disabled={!bd.canPrev} onClick={() => { setOffset(offset + 1); setSel(null); }}><ChevronLeft size={18} aria-hidden /></button>
                    <button type="button" className="hm-step" aria-label={t("periodNext")} disabled={!bd.canNext} onClick={() => { setOffset(offset - 1); setSel(null); }}><ChevronRight size={18} aria-hidden /></button>
                </div>
            </div>
            <div ref={box} className="hm-grid" role="group" aria-label={t("heatmapGrid")} onKeyDown={onKey} onPointerMove={onTouchDrag} onPointerDown={onTouchDrag}>
                {rows.map((row, ci) => {
                    let lastMonth = -1, lastLabel = -9;
                    return (
                        <div key={ci} className="hm-chunk" style={{ "--n": per, "--g": `${gap}px`, "--lw": `${labelWidth}px` } as React.CSSProperties}>
                            {row.map((wk, i) => {
                                const d = addDays(wk, 6), m = d.getMonth(), isNew = m !== lastMonth;
                                lastMonth = m;
                                if (!isNew || (i - lastLabel < 3 && i !== 0)) return null;
                                lastLabel = i;
                                return <span key={`m${i}`} className="hm-month" style={{ gridColumn: i + 2 }} aria-hidden>{fmt({ month: "short" }, new Date(d.getFullYear(), m, 1))}</span>;
                            })}
                            {[0, 1, 2, 3, 4, 5, 6].map((r) => [
                                <span key={`w${r}`} className="hm-weekday" style={{ gridRow: r + 2, gridColumn: 1 }} aria-hidden>{[1, 3, 5].includes(r) ? fmt({ weekday: "short" }, new Date(2024, 0, 7 + r)) : ""}</span>,
                                ...row.map((wk, i) => {
                                    const d = addDays(wk, r), k = keyOf(d), pos = { gridRow: r + 2, gridColumn: i + 2 };
                                    if (k < startKey || k > endKey) return <span key={k} className="hm-cell hm-out" style={pos} aria-hidden />;
                                    const e = byDate.get(k);
                                    return <button key={k} type="button" className="hm-cell" data-k={k} data-l={level(e?.n ?? 0, bands)} data-sel={k === sel || undefined}
                                        tabIndex={k === stop ? 0 : -1} style={pos} aria-label={`${dayText(k)}, ${dayStats(e)}`}
                                        onMouseEnter={() => setSel(k)} onFocus={() => setSel(k)} />;
                                }),
                            ])}
                        </div>
                    );
                })}
            </div>
            <div className="hm-readout" data-testid="heatmap-readout" aria-live="polite">
                {sel && sel >= startKey && sel <= endKey
                    ? <><b>{dayText(sel)}</b><br />{dayStats(byDate.get(sel))}</>
                    : days ? t("heatmapSummary", { n: total.toLocaleString(locale), d: days }) : null}
            </div>
            {!days && <div className="hm-empty">{t("emptyPeriod")}</div>}
            <ul className="hm-legend" aria-label={t("heatmapLegend")}>
                <li><span className="hm-swatch" data-l="0" aria-hidden />0</li>
                {bandLabels(bands).map((label, i) => <li key={label}><span className="hm-swatch" data-l={i + 1} aria-hidden />{label}</li>)}
            </ul>
        </section>
    );
}
