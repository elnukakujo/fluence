"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight, RotateCcw } from "lucide-react";
import { usePendingReviews } from "./usePendingReviews";

/** Home: one line when reviews are pending, linking to the list on Study. Nothing when none is. */
export default function PendingHomeCard({ userId }: { userId: string }) {
	const t = useTranslations("navBar");
	const { pending } = usePendingReviews(userId);
	if (pending.length === 0) return null;
	return (
		<Link href="/study" className="card flex min-h-14 items-center gap-3 !text-foreground no-underline">
			<RotateCcw aria-hidden size={20} className="text-accent-text" />
			<span className="flex flex-col"><strong>{t("pendingCount", { count: pending.length })}</strong><span className="text-sm text-muted">{pending.map((p) => p.language.name).join(" · ")}</span></span>
			<ChevronRight aria-hidden size={18} className="ml-auto text-muted" />
		</Link>
	);
}
