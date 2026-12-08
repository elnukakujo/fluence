import { getLessonCards, redirectIfOtherPending } from "@/api/review";
import ReviewSession from "@/components/review/ReviewSession";
import { getTranslations } from "next-intl/server";

export default async function GrammarFlashCardPage({ params }: { params: Promise<{ language_id: string; lesson_id: string }> }) {
    const t = await getTranslations("languages");
    const { language_id, lesson_id } = await params;
    await redirectIfOtherPending(language_id);      // one review per language: no other one starts while one is pending

    return (
        <main>
            <header>
                <h2>{t("grammarFlashcard")}</h2>
            </header>
            <ReviewSession items={await getLessonCards(language_id, lesson_id, "grammar")} options={{ languageId: language_id, finishAction: "lesson" }} />
        </main>
    );
}
