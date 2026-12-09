import type HomeStats from "@/interface/dataCollection/HomeStats";
import HomeHeadline from "./homeHeadline";
import AvailableLanguages from "./availableLanguages";
import PracticeHeatmap from "./practiceHeatmap";

/** `/api/stats/home` is ~90 % of Home's server time (the review queue of every language). These two wait for it on their own, so the greeting and the rest of the page stream out first. */
export async function HomeHeadlineAsync({ stats }: { stats: Promise<HomeStats | null> }) {
	const s = await stats;
	return s ? <HomeHeadline stats={s} /> : null;
}

export async function HomeGridAsync({ stats, history, title }: { stats: Promise<HomeStats | null>; history: React.ComponentProps<typeof PracticeHeatmap>["history"]; title: string }) {
	const s = await stats;
	return (
		<div className="dash-grid">
			<div className="dash-main"><AvailableLanguages summaries={s?.languages} title={title} /></div>
			<aside className="dash-aside"><PracticeHeatmap history={history} bands={s?.heatmap_bands} weekDelta={s?.week_delta} today={s?.today.date} /></aside>
		</div>
	);
}
