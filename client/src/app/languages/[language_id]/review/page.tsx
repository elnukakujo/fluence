import ReviewSession from "@/components/review/ReviewSession";
import { getQueueOrResume } from "@/api/review";
import { getTranslations } from "next-intl/server";

export default async function ReviewPage({ params }: { params: Promise<{ language_id: string }> }) {
    const t = await getTranslations("languages");
    const { language_id } = await params;
    const scope = { scope: "daily" } as const;
    const { items, resume } = await getQueueOrResume(language_id, scope);

    return (
        <main>
            <h1>{t("dailyReview")}</h1>
            <ReviewSession items={items} options={{ languageId: language_id, scope, resume }} />
        </main>
    );
}
