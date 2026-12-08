import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronRight, FileText, Tag } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getAllUserSources } from "@/api/source";
import { getAllUserTags } from "@/api/tag";
import SearchBar from "@/components/layout/searchBar";
import { getCurrentUserId } from "@/utils/user_cookie";

export default async function LibraryPage() {
	const userId = await getCurrentUserId();
	if (!userId) redirect("/");
	const t = await getTranslations("navBar");
	const [sources, tags] = await Promise.all([getAllUserSources(userId).catch(() => []), getAllUserTags(userId).catch(() => [])]);
	const rows = [
		{ href: "/library/sources", Icon: FileText, label: t("sourcesCount"), n: sources.length },
		{ href: "/library/tags", Icon: Tag, label: t("tagsCount"), n: tags.length },
	];
	return (
		<main className="flex flex-col gap-4">
			<h1>{t("library")}</h1>
			<p className="text-muted">{t("libraryLead")}</p>
			<div className="md:hidden"><SearchBar currentUserId={userId} /></div>
			<ul className="flex list-none flex-col gap-3 pl-0">
				{rows.map(({ href, Icon, label, n }) => (
					<li key={href}>
						<Link href={href} className="card flex min-h-14 items-center gap-3 !text-foreground no-underline">
							<Icon aria-hidden size={20} className="text-accent-text" />
							<span className="flex-1 font-medium">{label}</span>
							<span className="text-muted">{n}</span>
							<ChevronRight aria-hidden size={18} className="text-muted" />
						</Link>
					</li>
				))}
			</ul>
		</main>
	);
}
