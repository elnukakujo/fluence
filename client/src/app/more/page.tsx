import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/utils/user_cookie";
import MoreMenu from "@/components/layout/moreMenu";

/** Phone only: Inbox, Settings, Theme, Log out. On desktop these are in the top bar and the account menu, so /more goes Home. */
export default async function MorePage() {
	const userId = await getCurrentUserId();
	if (!userId) redirect("/");
	return <MoreMenu userId={userId} />;
}
