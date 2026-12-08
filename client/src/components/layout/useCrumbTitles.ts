"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { getLanguageById } from "@/api/language";
import { getLessonById } from "@/api/lesson";
import { getSourceById } from "@/api/source";
import { getTagById } from "@/api/tag";
import { crumbLabel } from "@/lib/crumbLabel";

const LOOKUP = { language: getLanguageById, lesson: getLessonById, source: getSourceById, tag: getTagById } as const;
const names = new Map<string, string>();   // entity:id -> name, for the life of the tab: a rename shows after a reload

/** The words for each page of a chain: translated labels at once, the names of languages, lessons, sources and tags as they arrive. */
export function useCrumbTitles(paths: string[]): Record<string, string> {
	const t = useTranslations("navBar");
	const [, bump] = useState(0);
	const key = paths.join("|");
	useEffect(() => {
		let live = true;
		for (const p of key.split("|").filter(Boolean)) {
			const l = crumbLabel(p);
			if (!("entity" in l) || names.has(`${l.entity}:${l.id}`)) continue;
			LOOKUP[l.entity](l.id).then((x: { name?: string; title?: string }) => {
				names.set(`${l.entity}:${l.id}`, x.name ?? x.title ?? "");
				if (live) bump((n) => n + 1);
			}, () => {});
		}
		return () => { live = false; };
	}, [key]);
	return Object.fromEntries(paths.map((p) => {
		const l = crumbLabel(p);
		return [p, "entity" in l ? names.get(`${l.entity}:${l.id}`) || t(`crumb${l.entity[0].toUpperCase()}${l.entity.slice(1)}`) : t(l.key)];
	}));
}
