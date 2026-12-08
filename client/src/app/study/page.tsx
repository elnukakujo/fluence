import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import StudyView from "@/components/study/studyView";
import { getCurrentUserId } from "@/utils/user_cookie";

export default async function StudyPage() {
	const userId = await getCurrentUserId();
	if (!userId) redirect("/");
	const t = await getTranslations("navBar");
	return (
		<main className="flex flex-col gap-4">
			<h1>{t("study")}</h1>
			<Suspense><StudyView userId={userId} /></Suspense>
		</main>
	);
}
