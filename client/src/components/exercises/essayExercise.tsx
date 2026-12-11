"use client";

import { type ExerciseRunnerProps } from "./exerciseFinish";
import { useAttemptScoring } from "./useAttemptScoring";
import { useEffect, useState } from "react";
import ExerciseCard, { Prompt, Support, Work } from "./exerciseCard";
import { useTranslations } from "next-intl";

import { evaluateText } from "@/api/process";
import AutoResizeTextArea from "@/components/ui/textArea/autoResizeTextArea";
import { getExerciseLevel } from "@/utils/speech_levels";
import ElementMediaCard from "@/components/elements/elementMediaCard";
import { CheckButton } from "./evaluatedFrame";
import FeedbackNote from "./feedbackNote";
import { HintSlot, CheckRow } from "./hintSlot";

export default function EssayExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const question = exercise.question || "";
    const answer = exercise.answer || "";
    const text_support = exercise.text_support || "";
    
    const [userAnswer, setUserAnswer] = useState<string>('');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [currentLevel, setCurrentLevel] = useState<{ label: string; description: string, stars: string } | null>(null);
    const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

    const { attempts, correct, submit, miss } = useAttemptScoring(exercise, onFinished);
    useEffect(() => {
        setUserAnswer('');
        setIsLoading(false);
        setCurrentLevel(null);
        setFeedbackMessage(null);
    }, [exercise]);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsLoading(true);

        evaluateText(exercise.id!, userAnswer).then(result => {
            setFeedbackMessage(result.feedback);
            setCurrentLevel(getExerciseLevel("essay", result.score, t));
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
            console.error("Error evaluating translation:", error);
        });
    };

    return (
        <ExerciseCard type="essay" attempts={attempts} onSubmit={handleSubmit}>
            <Prompt label={t("question")} text={question} />
            <Support label={t("textSupport")}>{text_support}</Support>
            <ElementMediaCard element={exercise}/>
            <HintSlot />
            <Work>
            <AutoResizeTextArea minRows={6} maxRows={24}
                value={userAnswer}
                onChange={(e) => setUserAnswer(e.target.value)}
                placeholder={t("referencePlaceholder")}
                disabled={attempts >= 3 || correct || isLoading}
            />
            {(!correct && attempts < 3) && (
                <CheckRow><CheckButton label={t("showCorrection")} loading={isLoading} /></CheckRow>
            )}

            {(correct || attempts > 0) && (
                <FeedbackNote verdict={correct ? "correct" : "wrong"} headline={correct ? t("correct") : t("someAnswersIncorrect", { attempt: attempts })} message={feedbackMessage} level={currentLevel}
                    reveal={answer && (correct || attempts >= 3) ? { label: correct ? t("correctAnswer") : t("providedExampleAnswer"), value: answer } : null} />
            )}
        </Work>
        </ExerciseCard>
    );
}