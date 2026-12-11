"use client";

import { type ExerciseRunnerProps } from "./exerciseFinish";
import { useEffect, useState, useCallback } from "react";
import { useAttemptScoring } from "./useAttemptScoring";
import { useTranslations } from "next-intl";
import ExerciseCard, { Prompt, Support, Work } from "./exerciseCard";
import { evaluateSpeech } from "@/api/process";
import dynamic from 'next/dynamic';
import { getExerciseLevel } from "@/utils/speech_levels";
import { speakingLabel } from "@/utils/speakingLabel";
import ProgressBar from "@/components/ui/progressBar";
import ElementMediaCard from "@/components/elements/elementMediaCard";
import { CheckButton } from "./evaluatedFrame";
import FeedbackNote from "./feedbackNote";
import { HintSlot, CheckRow } from "./hintSlot";
const AudioRecorder = dynamic(() => import('@/components/media/audioRecorder'), { ssr: false });

export default function SpeakingExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const question = exercise.question || "";
    const text_support = exercise.text_support || "";

    const { attempts, correct, submit, miss } = useAttemptScoring(exercise, onFinished);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [currentLevel, setCurrentLevel] = useState<{ label: string; description: string } | null>(null);
    const [similarity, setSimilarity] = useState<number | null>(null);
    const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
    const hasFeedback = correct || attempts > 0;

    // Lifted state from AudioRecorder via onStatusChange
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [resetKey, setResetKey] = useState<number>(0); // remounts AudioRecorder on exercise change
    const [showExample, setShowExample] = useState<boolean>(false);

    const hasRecording = !!audioUrl;

    // Reset everything when the exercise changes
    useEffect(() => {
        setCurrentLevel(null);
        setSimilarity(null);
        setAudioUrl(null);
        setFeedbackMessage(null);
        setResetKey((k) => k + 1); // remount AudioRecorder to clear its state
    }, [exercise]);

    // AudioRecorder calls this after a successful upload, giving us the server URL
    const handleUploadSuccess = useCallback((response: unknown) => {
        const res = response as { url?: string; file_url?: string };
        setAudioUrl(res.url ?? res.file_url ?? null);
    }, []);

    const handleSubmit = async () => {
        if (!audioUrl) return;
        setIsLoading(true);

        try {
            const result = await evaluateSpeech(String(exercise.id), audioUrl, 0);
            setFeedbackMessage(result.feedback);
            setCurrentLevel(getExerciseLevel("speaking", result.score, t));
            setSimilarity(result.score);

            if (result.correct) {
                submit(1, { correct: true, elements: result.elements });
            } else if (attempts >= 2) {
                submit(0, { final: true, correct: false, elements: result.elements }); // the third miss
            } else {
                miss();
            }

        } catch (error) {
            setFeedbackMessage(null);
            console.error("Error evaluating speaking:", error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <ExerciseCard type="speaking" attempts={attempts}>
            <Prompt label={t("speakThis")} text={question} />

            <Support label={t("textSupport")}>{text_support}</Support>

            <ElementMediaCard element={exercise}/>
            <HintSlot />
            <Work>

            {!correct && attempts < 3 && (
                <section className="flex flex-col gap-4">
                    <div className="flex flex-row space-x-2">
                        <button
                            type="button"
                            onClick={() => setShowExample((prev) => !prev)}
                            className="btn btn-secondary"
                        >
                            {showExample ? t("hideExample") : t("showExample")}
                        </button>
                        <AudioRecorder
                            key={resetKey}
                            onUploadSuccess={handleUploadSuccess}
                            onUploadError={console.error}
                        />
                    </div>
                    <CheckRow><CheckButton label={t("checkAnswer")} loading={isLoading} disabled={!hasRecording} type="button" onClick={handleSubmit} /></CheckRow>
                </section>
            )}

            {hasFeedback && currentLevel && (
                <FeedbackNote verdict={correct ? "correct" : "wrong"} headline={similarity !== null ? t(`speakingLabel.${speakingLabel(similarity).label}`) : currentLevel.label} message={feedbackMessage} level={currentLevel}>
                    {similarity !== null && <SpeakingBar similarity={similarity} />}
                    <p className="italic">{currentLevel.description}</p>
                </FeedbackNote>
            )}
            </Work>
        </ExerciseCard>
    );
}

/** The approximate result of a spoken answer: a label and a bar (text similarity minus the fixed offset, DM-63). */
function SpeakingBar({ similarity }: { similarity: number }) {
    const t = useTranslations("exercises");
    const { label, barValue } = speakingLabel(similarity);
    return <ProgressBar current={Math.round(barValue * 100)} total={100} showLabel={false} showPercent={false} thin accent ariaLabel={t(`speakingLabel.${label}`)} />;
}
