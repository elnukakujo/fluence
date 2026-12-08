"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import ReviewEntry from "@/components/review/reviewEntry";
import { usePendingReviews } from "./usePendingReviews";

/** Study: every pending review in a plain list (max one per language), then one tab per language with the ways to start a review.
 *  Words, characters and passages are components, never listed here. */
export default function StudyView({ userId }: { userId: string }) {
	const t = useTranslations("navBar");
	const router = useRouter();
	const path = usePathname();
	const params = useSearchParams();
	const { languages, pending } = usePendingReviews(userId);

	if (languages.length === 0) return <p className="text-muted">{t("studyNoLanguage")}</p>;

	const asked = params.get("language");
	const current = languages.find((l) => l.id === asked) ?? pending[0]?.language ?? languages[0];
	const isPending = (id?: string) => pending.some((p) => p.language.id === id);
	const select = (id: string) => router.replace(`${path}?language=${id}`);
	const onKey = (e: React.KeyboardEvent, i: number) => {
		const n = languages.length;
		const to = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i + n - 1) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
		if (to < 0) return;
		e.preventDefault();
		select(languages[to].id!);
		requestAnimationFrame(() => document.getElementById(`study-tab-${languages[to].id}`)?.focus());
	};
	const base = `/languages/${current.id}`;

	return (
		<div className="flex flex-col gap-6">
			<section aria-labelledby="pending-title" className="flex flex-col gap-3">
				<h2 id="pending-title" className="section-title">{t("pendingReviews")}</h2>
				{pending.length === 0 ? <p className="text-muted">{t("noPending")}</p> : (
					<ul className="flex list-none flex-col gap-3 pl-0">
						{pending.map(({ language }) => (
							<li key={language.id} className="card flex flex-col gap-2">
								<span className="font-serif text-lg">{language.flag} {language.name}</span>
								<ReviewEntry languageId={language.id!} href={`/languages/${language.id}/review`} groupClassName="w-full" />
							</li>
						))}
					</ul>
				)}
			</section>

			<section aria-labelledby="start-title" className="flex flex-col gap-3">
				<h2 id="start-title" className="section-title">{t("startReview")}</h2>
				<div role="tablist" aria-label={t("studyLanguages")} className="flex gap-1 overflow-x-auto">
					{languages.map((l, i) => {
						const on = l.id === current.id;
						return (
							<button key={l.id} id={`study-tab-${l.id}`} role="tab" type="button" aria-selected={on} aria-controls="study-panel" tabIndex={on ? 0 : -1}
								onClick={() => select(l.id!)} onKeyDown={(e) => onKey(e, i)}
								className={`relative min-h-11 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-medium ${on ? "bg-accent-soft text-accent-text" : "text-muted hover:bg-accent-soft"}`}>
								{l.name}
								{isPending(l.id) && <><span aria-hidden className="ml-2 inline-block size-2 rounded-full bg-badge" /><span className="sr-only">, {t("pendingTab")}</span></>}
							</button>
						);
					})}
				</div>
				<div id="study-panel" role="tabpanel" aria-labelledby={`study-tab-${current.id}`} className="flex flex-col gap-3">
					{isPending(current.id) && <p className="text-sm text-muted">{t("closedWhilePending")}</p>}
					<ReviewEntry hideWhenPending languageId={current.id!} href={`${base}/review`} className="btn btn-primary min-h-11 justify-center">{t("dailyReview")}</ReviewEntry>
					<ReviewEntry hideWhenPending languageId={current.id!} href={`${base}/review/custom`} className="btn btn-secondary min-h-11 justify-center">{t("customReview")}</ReviewEntry>
					<Link href={base} className="btn btn-secondary min-h-11 justify-center">{t("openLanguage", { name: current.name })}<ChevronRight aria-hidden size={16} /></Link>
				</div>
			</section>
		</div>
	);
}
