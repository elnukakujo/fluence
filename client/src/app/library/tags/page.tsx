import { redirect } from "next/navigation";
import { getAllUserTags } from "@/api/tag";
import Tag from "@/interface/systemData/Tag";
import LabelList from "@/components/labels/labelList";
import NavButton from "@/components/layout/navButton";
import { getCurrentUserId } from "@/utils/user_cookie";
import { getTranslations } from "next-intl/server";
import EmptyState from "@/components/ui/emptyState";

export default async function TagsPage() {
    const userId: string | null = await getCurrentUserId();
    if (!userId) redirect('/');
    const tags: Tag[] = await getAllUserTags(userId);
    const t = await getTranslations("tags");

    return (
        <div className="flex flex-col gap-4">
            <div className="flex justify-between items-baseline">
                <h1>{t("tags")}</h1>
                <NavButton path="/library/tags/new">{t("newTag")}</NavButton>
            </div>

            <LabelList kind="tag" empty={<EmptyState>{t("noTagsYet")}</EmptyState>}
                items={tags.map((x) => ({ id: x.id, label: x.name, color: x.color, description: x.description }))} />
        </div>
    );
}