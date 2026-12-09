"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { exerciseHintOptions } from "@/utils/cardHints";
import type Exercise from "@/interface/features/Exercise";

type Slots = { tray: HTMLElement | null; setTray: (e: HTMLElement | null) => void; line: HTMLElement | null; setLine: (e: HTMLElement | null) => void; reserve: boolean };
const Ctx = createContext<Slots | null>(null);

/** Where a runner lets the exercise hint show (RC-25). A runner renders `<HintSlot />` between its prompt and its answer area and `<HintCostLine />` right under its Check button;
 *  `ExerciseHint` puts the tray and the "Gain reduced for …" line there. A runner that renders none (or returns early) leaves the tray right under the Hint row, above the runner. */
export function HintSlotProvider({ exercise, children }: { exercise: Exercise; children: ReactNode }) {
    const [tray, setTray] = useState<HTMLElement | null>(null);
    const [line, setLine] = useState<HTMLElement | null>(null);
    const reserve = exerciseHintOptions(exercise, null).length > 0;   // the line's height is held from the first paint: taking a hint moves nothing under Check
    return <Ctx.Provider value={{ tray, setTray, line, setLine, reserve }}>{children}</Ctx.Provider>;
}

export const useHintSlots = () => useContext(Ctx);

/** The tray's place in a runner: after the prompt, before the answer area. Empty (and display:none) until a hint is taken. */
export function HintSlot() {
    const s = useContext(Ctx);
    return s ? <div ref={s.setTray} data-hint-slot="tray" className="empty:hidden" /> : null;
}

/** The place of the "Gain reduced for …" line: directly under the Check button (nothing in the DOM without a provider). */
export function HintCostLine() {
    const s = useContext(Ctx);
    return s ? <div ref={s.setLine} data-hint-slot="line" className={s.reserve ? "min-h-5" : ""} /> : null;
}

/** A Check control and the line under it ("Gain reduced for …"), one step apart whatever the form's own spacing. */
export function CheckRow({ children, className = "" }: { children: ReactNode; className?: string }) {
    return <div className={`flex flex-col gap-1 ${className}`}>{children}<HintCostLine /></div>;
}
