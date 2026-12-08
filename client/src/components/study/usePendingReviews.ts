"use client";

import { useEffect, useState } from "react";
import { getAvailableLanguages } from "@/api/language";
import { onPendingChange, pendingOf } from "@/lib/review/pending";
import type { ResumeEntry } from "@/api/review";
import type Language from "@/interface/containers/Language";

export type Pending = { language: Language; entry: ResumeEntry };

/** The learner's languages and which of them have a pending review (RC-29: at most one each; one cached request per language). Asks again on focus and when a review is restarted. */
export function usePendingReviews(userId: string | null) {
	const [state, setState] = useState<{ languages: Language[]; pending: Pending[]; ready: boolean }>({ languages: [], pending: [], ready: false });
	useEffect(() => {
		if (!userId) return;
		let live = true;
		const load = async () => {
			const languages: Language[] = await getAvailableLanguages(userId).catch(() => []);
			const entries = await Promise.all(languages.map((l) => pendingOf(l.id!)));
			if (!live) return;
			setState({ languages, pending: languages.flatMap((language, i) => (entries[i] ? [{ language, entry: entries[i]! }] : [])), ready: true });
		};
		load();
		const off = onPendingChange(load);
		window.addEventListener("focus", load);
		return () => { live = false; off(); window.removeEventListener("focus", load); };
	}, [userId]);
	return userId ? state : { languages: [], pending: [], ready: true };
}
