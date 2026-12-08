"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Flame } from "lucide-react";
import { getHomeStats } from "@/api/dailyStats";
import type HomeStats from "@/interface/dataCollection/HomeStats";
import ProgressRing from "@/components/ui/progressRing";

/** Today's answers against the learner's minimum as a small ring, and the streak. One tap goes Home, where the full card is. */
export default function GoalChip() {
	const t = useTranslations("home");
	const [stats, setStats] = useState<HomeStats | null>(null);
	useEffect(() => {
		const load = () => getHomeStats().then(setStats, () => setStats(null));
		load();
		window.addEventListener("focus", load);
		return () => window.removeEventListener("focus", load);
	}, []);
	if (!stats) return null;
	const { answers, min } = stats.today;
	return (
		<Link href="/" aria-label={`${t("today")}: ${t("todayProgress", { answers, min })}. ${t("streakDays", { count: stats.streak })}`}
			className="btn btn-secondary min-h-11 shrink-0 gap-1.5 !px-2 !no-underline">
			<ProgressRing value={answers} max={min} label="" size={26} stroke={4} />
			<Flame aria-hidden size={16} className="text-accent-text" />
			<span aria-hidden className="text-sm font-semibold tabular-nums">{stats.streak}</span>
		</Link>
	);
}
