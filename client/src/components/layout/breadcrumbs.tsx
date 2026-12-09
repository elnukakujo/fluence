"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { crumbsOf } from "@/lib/navTree";
import { middleEllipsis } from "@/lib/middleEllipsis";
import { useCrumbTitles } from "./useCrumbTitles";

/** Home › Japanese › Lesson 3 …: small muted text in the page flow. Every crumb but the last links to that page; long names are cut in the middle, the full name stays in `title`. */
export default function Breadcrumbs({ path }: { path: string }) {
	const t = useTranslations("navBar");
	const chain = crumbsOf(path);
	const title = useCrumbTitles(chain);
	return (
		<nav aria-label={t("breadcrumb")} className="min-w-0">
			<ol className="flex min-w-0 list-none flex-wrap items-center gap-x-0.5 pl-0 text-sm text-muted">
				{chain.map((p, i) => i === chain.length - 1
					? <li key={p} className="min-w-0 px-1 font-medium text-foreground" aria-current="page" title={title[p]}>{middleEllipsis(title[p])}</li>
					: <li key={p} className="flex min-w-0 items-center gap-0.5">
						<Link href={p} title={title[p]} aria-label={title[p]} className="inline-flex min-h-8 items-center rounded-md px-1 !text-muted underline-offset-2 hover:!text-foreground hover:underline pointer-coarse:min-h-11">{middleEllipsis(title[p])}</Link>
						<ChevronRight aria-hidden size={14} className="shrink-0 opacity-60" />
					</li>)}
			</ol>
		</nav>
	);
}
