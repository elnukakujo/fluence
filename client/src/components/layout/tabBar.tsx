"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { BookOpen, Ellipsis, Home, Library } from "lucide-react";
import { inSession, tabOf, type Tab } from "@/lib/navTree";

const TABS: { tab: Tab; href: string; Icon: typeof Home; key: string }[] = [
	{ tab: "home", href: "/", Icon: Home, key: "home" },
	{ tab: "study", href: "/study", Icon: BookOpen, key: "study" },
	{ tab: "library", href: "/library", Icon: Library, key: "library" },
	{ tab: "more", href: "/more", Icon: Ellipsis, key: "more" },
];

/** The phone's four places. Icon and label, the active one marked; a badge with the pending-review count on Study (the label carries the words). Hidden in a review run (focus mode). */
export default function TabBar({ pendingCount }: { pendingCount: number }) {
	const t = useTranslations("navBar");
	const path = usePathname();
	if (inSession(path)) return null;
	const current = tabOf(path);
	return (
		<nav aria-label={t("mainNav")} className="fixed inset-x-0 bottom-0 z-50 flex border-t border-border bg-surface/95 backdrop-blur-md md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
			{TABS.map(({ tab, href, Icon, key }) => {
				const on = tab === current;
				const n = tab === "study" ? pendingCount : 0;
				return (
					<Link key={tab} href={href} aria-current={on ? (path === href ? "page" : "true") : undefined}
						aria-label={n ? `${t(key)}, ${t("pendingCount", { count: n })}` : undefined}
						className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium !no-underline transition-colors ${on ? "!text-accent-text" : "!text-muted"}`}>
						<span className="relative">
							<Icon aria-hidden size={22} />
							{n > 0 && <span aria-hidden className="absolute -right-3 -top-1.5 min-w-4 rounded-full bg-badge px-1 text-center text-[0.6875rem] leading-4 text-white">{n}</span>}
						</span>
						<span aria-hidden={n ? true : undefined}>{t(key)}</span>
					</Link>
				);
			})}
		</nav>
	);
}
