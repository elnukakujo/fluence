"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Flame } from "lucide-react";
import { getTodayHeadline } from "@/api/dailyStats";
import type HomeStats from "@/interface/dataCollection/HomeStats";
import ProgressRing from "@/components/ui/progressRing";

/** Today's answers against the learner's minimum as a small ring, and the streak. Hover, focus or a tap opens the numbers (a tooltip described by the chip, Escape closes). */
export default function GoalChip() {
	const t = useTranslations("home");
	const id = useId();
	const [stats, setStats] = useState<Pick<HomeStats, "streak" | "today"> | null>(null);
	const [hover, setHover] = useState(false);
	const [focus, setFocus] = useState(false);
	const [pinned, setPinned] = useState(false);       // a tap, for touch (no hover there)
	useEffect(() => {
		const load = () => getTodayHeadline().then(setStats, () => setStats(null));
		load();
		window.addEventListener("focus", load);
		return () => window.removeEventListener("focus", load);
	}, []);
	useEffect(() => {
		if (!pinned) return;
		const away = (e: PointerEvent) => !(e.target as Element).closest(`[data-goal-chip]`) && setPinned(false);
		document.addEventListener("pointerdown", away);
		return () => document.removeEventListener("pointerdown", away);
	}, [pinned]);
	const open = hover || focus || pinned;
	const close = () => { setHover(false); setFocus(false); setPinned(false); };
	useEffect(() => {      // dismissible wherever the focus is (WCAG 1.4.13), e.g. a hover-only popover
		if (!open) return;
		const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
		document.addEventListener("keydown", esc);
		return () => document.removeEventListener("keydown", esc);
	}, [open]);
	if (!stats) return null;
	const { answers, min, validated } = stats.today;
	return (
		<div data-goal-chip className="relative shrink-0" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
			<button type="button" aria-expanded={open} aria-describedby={open ? id : undefined} aria-label={`${t("today")}, ${t("streakDays", { count: stats.streak })}`}
				onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onClick={() => setPinned((p) => !p)}
				className="bar-pill goal" data-state={validated ? "done" : stats.streak === 0 ? "zero" : "going"}>
				<ProgressRing value={answers} max={min} label="" size={26} stroke={4} tone={validated ? "success" : "accent"} />
				<Flame aria-hidden size={16} />
				<span aria-hidden className="text-sm font-semibold tabular-nums">{stats.streak}</span>
			</button>
			{open && (
				<div id={id} role="tooltip" className="absolute right-0 top-full z-50 mt-2 flex w-64 max-w-[calc(100vw-1rem)] flex-col gap-1 rounded-xl border border-border bg-surface p-3 text-left shadow-lg">
					<span className="tile-label">{t("today")}</span>
					<strong className="font-serif text-lg text-ink">{t("todayProgress", { answers, min })}</strong>
					<span className="text-sm text-muted">{validated ? t("streakDone") : t("todayHint", { left: Math.max(0, min - answers) })}</span>
					<span className="mt-1 flex items-center gap-1.5 border-t border-border pt-2 text-sm font-medium"><Flame aria-hidden size={14} className="text-accent-text" />{t("streak")}: {t("streakDays", { count: stats.streak })}</span>
				</div>
			)}
		</div>
	);
}
