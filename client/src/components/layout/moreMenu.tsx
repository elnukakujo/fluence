"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRight, Inbox, LogOut, Settings } from "lucide-react";
import { getInbox } from "@/api/inbox";
import { logout } from "@/api/user";
import { isPhone } from "@/lib/navTree";
import ThemeToggle from "@/components/layout/themeToggle";

const row = "card flex min-h-14 w-full items-center gap-3 text-left !text-foreground no-underline";

/** Phone-only page behind the More tab. Desktop has these in the top bar and the account menu. */
export default function MoreMenu({ userId }: { userId: string }) {
	const t = useTranslations("navBar");
	const router = useRouter();
	const [count, setCount] = useState(0);
	useEffect(() => { if (!isPhone()) router.replace("/"); }, [router]);
	useEffect(() => { getInbox().then((i) => setCount(i.count), () => setCount(0)); }, []);
	return (
		<main className="flex flex-col gap-4">
			<h1>{t("moreTitle")}</h1>
			<Link href="/inbox" className={row}>
				<Inbox aria-hidden size={20} className="text-accent-text" /><span className="flex-1 font-medium">{t("crumbInbox")}</span>
				{count > 0 && <span className="rounded-full bg-badge px-2 text-sm text-white">{count}</span>}<ChevronRight aria-hidden size={18} className="text-muted" />
			</Link>
			<Link href={`/user/${userId}/update`} className={row}>
				<Settings aria-hidden size={20} className="text-accent-text" /><span className="flex-1 font-medium">{t("settings")}</span><ChevronRight aria-hidden size={18} className="text-muted" />
			</Link>
			<ThemeToggle labelled className={`${row} font-medium`} />
			<button type="button" className={`${row} font-medium`} onClick={async () => { await logout(); router.push("/"); router.refresh(); }}>
				<LogOut aria-hidden size={20} className="text-accent-text" />{t("logout")}
			</button>
		</main>
	);
}
