"use client";

import { useTranslations } from "next-intl";
import { TriangleAlert } from "lucide-react";
import type Exercise from "@/interface/features/Exercise";

/** D6: an exercise linked to no vocabulary, grammar or calligraphy element moves no score; practised on purpose it says so (the server flags `no_score`, a page
 *  that has the links computes it). The same `.card` + status pattern as RunnerBoundary, warn tone, never a blocking dialog. */
export const hasNoScore = (e: Exercise) => e.no_score ?? ([e.related_vocabulary, e.related_grammar, e.related_calligraphy].every(Array.isArray) && !(e.related_vocabulary!.length + e.related_grammar!.length + e.related_calligraphy!.length));

export default function NoScoreNotice({ exercise }: { exercise: Exercise }) {
    const t = useTranslations("elements");
    if (!hasNoScore(exercise)) return null;
    return (
        <div className="card flex items-start gap-2 border-warning" role="status" data-testid="no-score-notice">
            <TriangleAlert size={18} className="mt-0.5 shrink-0 text-warning" aria-hidden />
            <div><p className="m-0 font-medium">{t("noScoreTitle")}</p><p className="m-0 text-sm text-muted">{t("noScoreBody")}</p></div>
        </div>
    );
}
