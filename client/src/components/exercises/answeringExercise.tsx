"use client";

import { type ExerciseRunnerProps } from "./exerciseFinish";
import { useAttemptScoring } from "./useAttemptScoring";
import { useEffect, useState } from "react";
import ExerciseCard, { Prompt, Support, Work } from "./exerciseCard";
import { useTranslations } from "next-intl";

import { evaluateText } from "@/api/process";
import ElementMediaCard from "@/components/elements/elementMediaCard";
import { getExerciseLevel } from "@/utils/speech_levels";
import AutoResizeTextArea from "@/components/ui/textArea/autoResizeTextArea";
import { CheckButton } from "./evaluatedFrame";
import FeedbackNote from "./feedbackNote";
import { HintSlot, CheckRow } from "./hintSlot";

export default function AnsweringExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const question = exercise.question || "";
    const answer = exercise.answer || "";
    const text_support = exercise.text_support || "";
    
    const [userAnswer, setUserAnswer] = useState<string>('');

    const [currentLevel, setCurrentLevel] = useState<{ label: string; description: string, stars: string } | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
    const { attempts, correct, submit, miss } = useAttemptScoring(exercise, onFinished);
    const hasFeedback = correct || attempts > 0;

    useEffect(() => {
        setUserAnswer('');
        setCurrentLevel(null);
        setIsLoading(false);
        setFeedbackMessage(null);
    }, [exercise]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        evaluateText(exercise.id!, userAnswer).then((result) => {
            setFeedbackMessage(result.feedback);
            setCurrentLevel(getExerciseLevel("answering", result.score, t));
            if (result.correct === true) {
                submit(result.score, { final: true, correct: true, elements: result.elements });
            } else if (attempts >= 2) {
                submit(result.score, { final: true, correct: false, elements: result.elements }); // the third miss
            } else {
                miss();
            }
            setIsLoading(false);
        }).catch((error) => {
            setFeedbackMessage(null);
            setIsLoading(false);
            console.error("Error evaluating answer:", error);
        });
    };

    return (
        <ExerciseCard type="answering" attempts={attempts} onSubmit={handleSubmit}>
            <Prompt label={t("question")} text={question} />
            <Support label={t("textSupport")}>{text_support}</Support>
            <ElementMediaCard element={exercise}/>
            <HintSlot />
            <Work>
            <AutoResizeTextArea minRows={3} maxRows={14}
                value={userAnswer}
                onChange={(e) => setUserAnswer(e.target.value)}
                disabled={isLoading || correct || attempts >= 3}
            />
            { !correct && attempts < 3 ? (
                <CheckRow><CheckButton label={t("checkAnswers")} loading={isLoading} /></CheckRow>
            ) : null}

            {hasFeedback && currentLevel && (
                <FeedbackNote verdict={correct ? "correct" : "wrong"} headline={correct ? t("correct") : t("someAnswersIncorrect", { attempt: attempts })} message={feedbackMessage} level={currentLevel}
                    reveal={correct || attempts >= 3 ? { label: t("correctAnswer"), value: answer } : null} />
            )}
        </Work>
        </ExerciseCard>
    );
}