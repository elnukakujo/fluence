"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { crumbsOf } from "@/lib/navTree";
import { useCrumbTitles } from "./useCrumbTitles";

/** Home › Japanese › Lesson 3 …: every crumb but the last is a link to that page (the same chain Back walks). */
export default function Breadcrumbs({ path }: { path: string }) {
	const t = useTranslations("navBar");
	const chain = crumbsOf(path);
	const title = useCrumbTitles(chain);
	return (
		<nav aria-label={t("breadcrumb")} className="min-w-0">
			<ol className="flex min-w-0 list-none flex-wrap items-center gap-x-1 pl-0 text-sm">
				{chain.map((p, i) => i === chain.length - 1
					? <li key={p} className="min-w-0 truncate font-medium" aria-current="page">{title[p]}</li>
					: <li key={p} className="flex min-w-0 items-center gap-1">
						<Link href={p} className="inline-flex min-h-11 max-w-[14rem] items-center truncate rounded-md px-1 !text-muted hover:!text-foreground">{title[p]}</Link>
						<ChevronRight aria-hidden size={14} className="shrink-0 text-muted" />
					</li>)}
			</ol>
		</nav>
	);
}
