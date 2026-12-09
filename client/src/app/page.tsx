import { Suspense } from "react";
import { HomeGridAsync, HomeHeadlineAsync } from "@/components/language/homeAsync";
import { getUserById } from "@/api/user";
import { getDailyStatsHistory, getHomeStats } from "@/api/dailyStats";
import Invites from "@/components/collaboration/invites";
import ConsentRequests from "@/components/collaboration/consentRequests";
import NavButton from "@/components/layout/navButton";
import SearchBar from "@/components/layout/searchBar";
import PendingHomeCard from "@/components/study/pendingHomeCard";
import LoginForm from "@/components/user/loginForm";
import User from "@/interface/systemData/User";
import { getCurrentUserId } from "@/utils/user_cookie";
import { getTranslations } from "next-intl/server";

export default async function Home() {
  const userId = await getCurrentUserId();

  // No cookie -> show user picker
  if (!userId) {
    return (
      <main>
        <LoginForm />
      </main>
    );
  }

  // Start the slow stats now, wait only for the cheap calls: the page streams out around them (see homeAsync).
  const stats = getHomeStats().catch(() => null);      // the page still works without the headline numbers
  const [user, history, t] = await Promise.all([getUserById(userId) as Promise<User | null>, getDailyStatsHistory(userId), getTranslations("home")]);

  // If user not found, fallback to picker
  if (!user) {
    return (
      <main>
        <LoginForm />
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-6">
      <header className="page-head">
        <div className="flex flex-col gap-1">
          <h1>{t("greeting", { name: user.display_name || user.username })}</h1>
          <p className="text-muted">{t("whatToStudy")}</p>
        </div>
        <NavButton path="/languages/new">
          <p>{t("createNewLanguage")}</p>
        </NavButton>
      </header>
      <div className="md:hidden"><SearchBar currentUserId={userId} /></div>
      <PendingHomeCard userId={userId} />
      <Suspense fallback={<div className="skeleton h-32" aria-hidden />}><HomeHeadlineAsync stats={stats} /></Suspense>
      <Invites />
      <ConsentRequests />
      <Suspense fallback={<div className="dash-grid"><div className="skeleton h-40" aria-hidden /><div className="skeleton hidden h-56 lg:block" aria-hidden /></div>}>
        <HomeGridAsync stats={stats} history={history} title={t("yourLanguages")} />
      </Suspense>
    </main>
  );
}
