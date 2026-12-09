"use client";

import { type ExerciseRunnerProps } from "./exerciseFinish";
import { useState } from "react";
import ExerciseCard, { Prompt, Support, Work } from "./exerciseCard";
import OptionList from "./optionList";
import { FeedbackPanel } from "./evaluatedFrame";
import { useTranslations } from "next-intl";

import { useAttemptScoring } from "./useAttemptScoring";
import ElementMediaCard from "@/components/elements/elementMediaCard";
import MissingContentNotice from "./missingContentNotice";
import { HintSlot, CheckRow } from "./hintSlot";

export default function TrueFalseExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">){
    const t = useTranslations("exercises");
    const content = exercise.content as { statement: string; answer: boolean } | null;
    const text_support = exercise.text_support || "";

    const [userAnswer, setUserAnswer] = useState<boolean>(true);
    const { attempts, correct, finished, submit } = useAttemptScoring(exercise, onFinished);
    const hasFeedback = finished;

    if (!content) return <MissingContentNotice />;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (userAnswer === content.answer) submit(1);
        else submit(0, { final: true }); // a wrong true/false is final
    };

    return (
        <ExerciseCard type="true_false" attempts={attempts}>
            <Prompt label={t("statement")} text={content.statement} />
            <Support label={t("textSupport")}>{text_support}</Support>
            <ElementMediaCard element={exercise}/>
            <HintSlot />
            <Work>
                <OptionList variant="pair" options={[t("true"), t("false")]} selected={[userAnswer ? 0 : 1]} onToggle={(i) => setUserAnswer(i === 0)}
                    correct={hasFeedback ? [content.answer ? 0 : 1] : undefined} label={t("statement")} />
                {!hasFeedback && (
                    <CheckRow>
                        <button type="button" onClick={handleSubmit} className="btn btn-primary w-fit" disabled={correct}>{t("checkAnswer")}</button>
                    </CheckRow>
                )}
                {hasFeedback && (
                    <FeedbackPanel correct={correct}>
                        <p>{correct ? t("wellDone") : t("wrongAnswer", { correctAnswer: content.answer ? t("true") : t("false") })}</p>
                    </FeedbackPanel>
                )}
            </Work>
        </ExerciseCard>
    );
}
