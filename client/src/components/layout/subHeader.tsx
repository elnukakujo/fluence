"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { parentOf } from "@/lib/navTree";
import Breadcrumbs from "./breadcrumbs";
import { useCrumbTitles } from "./useCrumbTitles";

/** Desktop only, under the top bar: a labelled Back pill (the parent's name), the breadcrumbs, and the pending-review link. */
export default function SubHeader({ path, pendingCount }: { path: string; pendingCount: number }) {
	const t = useTranslations("navBar");
	const parent = (parentOf(path) as string | null) ?? "/";   // desktop chain: this bar shows from md only, and server and client must agree
	const title = useCrumbTitles([parent]);
	return (
		<div className="hidden border-b border-border bg-surface/70 md:block">
			<div className="mx-auto flex min-h-12 w-full max-w-6xl items-center gap-4 px-6 lg:px-8">
				<Link href={parent} aria-label={t("backTo", { name: title[parent] })} className="btn btn-secondary min-h-11 shrink-0 gap-1.5 !no-underline">
					<ArrowLeft aria-hidden size={16} />{title[parent]}
				</Link>
				<Breadcrumbs path={path} />
				<span className="flex-1" />
				{pendingCount > 0 && (
					<Link href="/study" className="btn btn-secondary min-h-11 shrink-0 gap-2 !no-underline">
						<RotateCcw aria-hidden size={16} />{t("pendingReviews")}
						<span className="rounded-full bg-badge px-2 text-xs text-white">{pendingCount}</span>
					</Link>
				)}
			</div>
		</div>
	);
}
