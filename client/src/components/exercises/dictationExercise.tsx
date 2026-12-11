"use client";

import { useFinished, type ExerciseRunnerProps } from "./exerciseFinish";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import Exercise from "@/interface/features/Exercise";
import { evaluateText, type ElementVerdict } from "@/api/process";
import { creditExercise } from "./creditExercise";
import AutoResizeTextArea from "@/components/ui/textArea/autoResizeTextArea";
import ElementMediaCard from "@/components/elements/elementMediaCard";
import { getExerciseLevel } from "@/utils/speech_levels";
import { useLineAudio } from "./lineAudio";
import LineAudioButton from "./lineAudioButton";
import GenerateAudioButton from "./generateAudioButton";
import { CheckButton, FeedbackPanel } from "./evaluatedFrame";
import ExerciseCard, { Prompt, Work } from "./exerciseCard";
import { scriptLang } from "@/components/ui/richText";
import { HintSlot, CheckRow } from "./hintSlot";

type DictationContent = { lines: { text: string; audioIndex: number | null }[] };

export default function DictationExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const lines = (exercise.content as DictationContent | undefined)?.lines ?? [];
    const [index, setIndex] = useState(0);
    const [typed, setTyped] = useState<string[]>([]);
    const [done, setDone] = useState(false);
    const [loading, setLoading] = useState(false);
    const [feedback, setFeedback] = useState<{ message: string | null; level: string; correct: boolean } | null>(null);
    const startTimeRef = useRef<number>(performance.now());
    useFinished(done, onFinished);
    const audio = useLineAudio(exercise);

    useEffect(() => { setIndex(0); setTyped([]); setDone(false); setFeedback(null); startTimeRef.current = performance.now(); }, [exercise]);

    if (!lines.length) return null;
    if (exercise.needs?.length) return <ExerciseCard type="dictation"><Prompt label={t("question")} text={exercise.question} /><p>{t("dictationNeedsAudio")}</p><GenerateAudioButton exercise={exercise} /></ExerciseCard>;
    const last = index === lines.length - 1;
    const set = (v: string) => setTyped((a) => { const n = [...a]; n[index] = v; return n; });

    const submit = async () => {
        const text = lines.map((_, i) => (typed[i] ?? "").trim()).filter(Boolean).join(" ");
        setLoading(true);
        let score = 0, message: string | null = null, correct = false, elements: ElementVerdict[] | undefined;
        try {
            if (text) {   // nothing typed = score 0, no server call
                const result = await evaluateText(exercise.id!, text);
                score = result.score; message = result.feedback; correct = result.correct === true; elements = result.elements;
            }
            setFeedback({ message, correct, level: getExerciseLevel("translate", score, t).label });
            setDone(true);
            creditExercise(exercise, score, Math.round(performance.now() - startTimeRef.current), false, 1, undefined, { passed: correct, elements });
        } catch (e) {
            console.error("Error evaluating dictation:", e);
        } finally {
            setLoading(false);
        }
    };

    return (
        <ExerciseCard type="dictation">
            <Prompt label={t("question")} text={exercise.question} />
            <ElementMediaCard element={{ ...exercise, audio_files: [] }} />   {/* the per-line control is the only audio */}
            <HintSlot />
            <Work>
                {!done ? (
                    <section className="flex flex-col gap-3">
                        <p className="lbl">{t("lineOf", { current: index + 1, total: lines.length })}</p>
                        <div><LineAudioButton audio={audio} line={lines[index]} label={t("readingLinePlay", { n: index + 1 })} /></div>
                        <AutoResizeTextArea minRows={1} maxRows={4} resize="none" value={typed[index] ?? ""} onChange={(e) => set(e.target.value)} placeholder={t("dictationPlaceholder")} />
                        {last ? (
                            <CheckRow><CheckButton label={t("checkAnswer")} loading={loading} type="button" onClick={submit} /></CheckRow>
                        ) : (
                            <button type="button" className="btn btn-primary" onClick={() => setIndex(index + 1)}>{t("nextLine")}</button>
                        )}
                    </section>
                ) : feedback && (
                    <FeedbackPanel correct={feedback.correct}>
                        <p>{feedback.level}</p>
                        {feedback.message && <p>{feedback.message}</p>}
                        <div><p className="lbl">{t("correctAnswer")}</p><div className="xc-solution" lang={scriptLang(exercise.answer ?? "")}>{exercise.answer}</div></div>
                    </FeedbackPanel>
                )}
            </Work>
            {audio.toast}
        </ExerciseCard>
    );
}
