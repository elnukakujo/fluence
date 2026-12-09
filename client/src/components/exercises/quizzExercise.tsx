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

export default function QuizzExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const content = exercise.content as { options: string[]; correct: number[] } | null;
    const text_support = exercise.text_support || "";

    const [selected, setSelected] = useState<number[]>([]);
    const { attempts, correct, finished, submit } = useAttemptScoring(exercise, onFinished);
    const hasFeedback = finished;

    if (!content) return <MissingContentNotice />;

    const toggleOption = (i: number) => {
        if (correct) return;
        const several = content.correct.length > 1; // radio shape for one answer, checkbox shape for several
        setSelected(prev => prev.includes(i) ? prev.filter(x => x !== i) : several ? [...prev, i] : [i]);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const a = [...selected].sort();
        const b = [...content.correct].sort();
        const matches = a.length === b.length && a.every((v, i) => v === b[i]);

        if (matches) submit(1);
        else submit(0, { final: true }); // a wrong quiz answer is final
    };

    return (
        <ExerciseCard type="quizz" attempts={attempts}>
            <Prompt label={t("question")} text={exercise.question} />
            <Support label={t("textSupportColon")}>{text_support}</Support>
            <ElementMediaCard element={exercise} />
            <HintSlot />
            <Work>
                <OptionList options={content.options} selected={selected} onToggle={toggleOption} multiple={content.correct.length > 1} correct={hasFeedback ? content.correct : undefined} />
                {!hasFeedback && (
                    <CheckRow>
                        <button type="button" onClick={handleSubmit} className="btn btn-primary w-fit" disabled={selected.length === 0}>{t("checkAnswer")}</button>
                    </CheckRow>
                )}
                {hasFeedback && (
                    <FeedbackPanel correct={correct}>
                        <p>{correct ? t("wellDone") : t("wrongAnswerQuizz", { attempt: attempts, answers: content.correct.map(i => content.options[i]).join(", ") })}</p>
                    </FeedbackPanel>
                )}
            </Work>
        </ExerciseCard>
    );
}
