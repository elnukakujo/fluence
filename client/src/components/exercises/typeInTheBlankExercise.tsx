"use client";

import { type ExerciseRunnerProps } from "./exerciseFinish";
import { evaluateText } from "@/api/process";
import { useAttemptScoring } from "./useAttemptScoring";
import { blankQuality } from "@/utils/typedAnswer";
import type Exercise from "@/interface/features/Exercise";
import { useEffect, useState } from "react";
import ExerciseCard, { Support, Work } from "./exerciseCard";
import BlankText from "./blankText";
import { useTranslations } from "next-intl";
import { getExerciseLevel } from "@/utils/speech_levels";
import ElementMediaCard from "@/components/elements/elementMediaCard";
import MissingContentNotice from "./missingContentNotice";
import { CheckButton } from "./evaluatedFrame";
import FeedbackNote from "./feedbackNote";
import { HintSlot, CheckRow } from "./hintSlot";

export default function TypeInTheBlankExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const content = exercise.content as { segments: string[]; blanks: { options?: string[]; answer: string }[] } | null;
    const text_support = exercise.text_support || "";
    const segments = content?.segments ?? [];
    const blanks = content?.blanks ?? [];
    const correctAnswers = blanks.map(b => b.answer);

    const [filledAnswers, setFilledAnswers] = useState<(string | null)[]>(Array(blanks.length).fill(null));
    const { attempts, correct, submit, miss } = useAttemptScoring(exercise, onFinished);
    const hasFeedback = correct || attempts > 0;
    const [currentLevel, setCurrentLevel] = useState<{ label: string; description: string, stars: string } | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
    useEffect(() => {
        setFilledAnswers(Array(blanks.length).fill(null));
        setCurrentLevel(null);
        setIsLoading(false);
        setFeedbackMessage(null);
    }, [exercise]);

    if (!content) return <MissingContentNotice />;

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsLoading(true);

        // Only what the learner typed in the blanks is graded, the same shape as the stored answer ("a, b").
        const userText = blanks.map((_, i) => (filledAnswers[i] ?? "").trim()).join(", ");

        evaluateText(exercise.id!, userText).then((result) => {
            setFeedbackMessage(result.feedback);
            setCurrentLevel(getExerciseLevel("type_in_the_blank", result.score, t));
            const parts = (result.blanks as number[] | undefined)?.map(blankQuality);   // each blank credits the element it tests
            if (result.correct === true) {
                submit(result.score, { final: true, correct: true, parts, elements: result.elements });
            } else if (attempts >= 2) {
                submit(result.score, { final: true, correct: false, parts, elements: result.elements }); // the third miss
            } else {
                miss();
            }
            setIsLoading(false);
        }).catch((error) => {
            setFeedbackMessage(null);
            setIsLoading(false);
            console.error("Error evaluating fill-in-the-blank:", error);
        });
    };

    const gap = (idx: number, w: number) => {
        const wrong = hasFeedback && !correct && (filledAnswers[idx] ?? "").trim() !== correctAnswers[idx];
        const v = correct ? "ok" : hasFeedback ? (wrong ? "ko" : "ok") : undefined;
        return (
            <>
                <input
                    type="text" className="gp" style={{ "--w": `${w}em` } as React.CSSProperties} data-v={v} aria-label={t("blankN", { n: idx + 1 })}
                    value={filledAnswers[idx] ?? ""} disabled={correct || attempts >= 3} autoComplete="off" autoCapitalize="off" spellCheck={false}
                    onChange={(e) => {
                        if (attempts >= 3) return;
                        const val = e.target.value;
                        setFilledAnswers(prev => { const next = [...prev]; next[idx] = val; return next; });
                    }}
                />
                {wrong && attempts >= 3 && <span className="exp">→ {correctAnswers[idx]}</span>}
            </>
        );
    };

    return (
        <ExerciseCard type="type_in_the_blank" attempts={attempts} onSubmit={handleSubmit}>
            <Support label={t("textSupportColon")}>{text_support}</Support>
            <ElementMediaCard element={exercise}/>
            <HintSlot />
            <Work>
                <BlankText segments={segments} answers={correctAnswers} renderGap={gap} />
                {!correct && attempts < 3 && (
                    <CheckRow><CheckButton label={t("checkAnswers")} loading={isLoading} /></CheckRow>
                )}
                {hasFeedback && (
                    <FeedbackNote verdict={correct ? "correct" : "wrong"} headline={correct ? t("wellDone") : t("someAnswersIncorrect", { attempt: attempts })} message={feedbackMessage} level={currentLevel}
                        reveal={attempts >= 3 && !correct ? { label: t("correctAnswersLabel"), value: correctAnswers.join(", ") } : null} />
                )}
            </Work>
        </ExerciseCard>
    );
}
