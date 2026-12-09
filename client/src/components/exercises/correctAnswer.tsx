"use client";

import { useTranslations } from "next-intl";
import { solutionLines } from "./exerciseFinish";
import { FeedbackPanel } from "./evaluatedFrame";
import type Exercise from "@/interface/features/Exercise";

/** The solution of a given-up exercise, announced to screen readers. */
export default function CorrectAnswer({ exercise }: { exercise: Exercise }) {
    const t = useTranslations("exercises");
    const lines = solutionLines(exercise);
    if (!lines.length) return null;
    return (
        <FeedbackPanel correct>
            <p>{t("correctAnswer")}</p>
            <div className="xc-solution">{lines.join("\n")}</div>
        </FeedbackPanel>
    );
}
