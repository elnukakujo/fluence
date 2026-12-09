"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, Search, X } from "lucide-react";
import SearchBar from "@/components/layout/searchBar";
import AccountMenu from "@/components/layout/accountMenu";
import LocaleSwitcher from "@/components/layout/localeSwitcher";
import ImportsIndicator from "@/components/ingestion/importsIndicator";
import InboxBadge from "@/components/layout/inboxBadge";
import GoalChip from "@/components/layout/goalChip";
import TabBar from "@/components/layout/tabBar";
import { useCrumbTitles } from "@/components/layout/useCrumbTitles";
import { usePendingReviews } from "@/components/study/usePendingReviews";
import { inSession, parentOf, tabOf } from "@/lib/navTree";

const links = [
	{ href: "/", key: "home", tab: "home" },
	{ href: "/study", key: "study", tab: "study" },
	{ href: "/library", key: "library", tab: "library" },
] as const;
const TAB_ROOTS = ["/", "/study", "/library", "/more"];

export default function NavBar({ currentUserId }: { currentUserId: string | null }) {
	const t = useTranslations("navBar");
	const pathname = usePathname();
	const [searchOpen, setSearchOpen] = useState(false);
	const { pending: all } = usePendingReviews(currentUserId);
	const pending = inSession(pathname) ? [] : all;     // inside a review nothing else asks for attention
	const parent = (parentOf(pathname, { phone: true }) as string | null) ?? "/";
	const parentTitle = useCrumbTitles([parent])[parent];

	useEffect(() => setSearchOpen(false), [pathname]);

	const showBack = !TAB_ROOTS.includes(pathname);
	const current = tabOf(pathname);

	return (
		<>
			<header className="sticky top-0 z-50 border-b border-border bg-surface/90 backdrop-blur-md">
				<div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-8">
					<div className="flex min-w-0 shrink-0 items-center gap-2">
						{/* Phone Back: the parent page, named; desktop uses the in-page breadcrumbs (PageTrail) */}
						{showBack && currentUserId && (
							<Link href={parent} aria-label={t("backTo", { name: parentTitle })} className="bar-pill ico shrink-0 md:hidden"><ArrowLeft aria-hidden size={18} /></Link>
						)}
						<Link href="/" className="flex min-h-11 min-w-11 items-center gap-1 rounded-xl" aria-label="Fluence">
							<img src="/fluence-mark.svg" alt="" aria-hidden="true" className="h-10 w-10 shrink-0 sm:h-11 sm:w-11" />
							<span className="font-serif text-2xl font-semibold tracking-tight text-foreground max-sm:hidden">Fluence</span>
						</Link>
					</div>

					{currentUserId && (
						<nav aria-label={t("mainNav")} className="hidden items-center gap-1 md:flex">
							{links.map(({ href, key, tab }) => {
								const active = current === tab;
								return (
									<Link key={href} href={href} aria-current={active ? (pathname === href ? "page" : "true") : undefined}
										className={`relative inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-sm font-medium !no-underline transition-colors ${active ? "!text-accent-text" : "!text-muted hover:bg-accent-soft hover:!text-foreground"}`}>
										{t(key)}
										{tab === "study" && pending.length > 0 && <span aria-hidden className="ml-1.5 inline-block size-2 rounded-full bg-badge align-middle" />}
										{active && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" />}
									</Link>
								);
							})}
						</nav>
					)}

					<div className="flex-1" />

					{currentUserId && (
						<>
							<div className="hidden w-64 xl:w-80 lg:block"><SearchBar currentUserId={currentUserId} /></div>
							<button type="button" className="bar-pill ico hidden shrink-0 md:inline-flex lg:hidden" aria-label={searchOpen ? t("closeSearch") : t("openSearch")} aria-expanded={searchOpen} onClick={() => setSearchOpen((o) => !o)}>
								{searchOpen ? <X aria-hidden size={18} /> : <Search aria-hidden size={18} />}
							</button>
							<div className="max-md:hidden"><InboxBadge /></div>
							<GoalChip />
							<ImportsIndicator />
							<span aria-hidden className="mx-1 h-6 w-px bg-border max-md:hidden" />
						</>
					)}
					<LocaleSwitcher currentUserId={currentUserId} />
					{currentUserId && <div className="max-md:hidden"><AccountMenu userId={currentUserId} /></div>}
				</div>

				{currentUserId && searchOpen && (
					<div className="absolute inset-x-0 top-full border-b border-border bg-surface px-3 py-3 shadow-md sm:px-6 lg:hidden" onKeyDown={(e) => e.key === "Escape" && setSearchOpen(false)}>
						<div className="mx-auto max-w-6xl"><SearchBar currentUserId={currentUserId} autoFocus /></div>
					</div>
				)}
			</header>

			{currentUserId && <TabBar pendingCount={pending.length} />}
		</>
	);
}
