"use client";

import { useFinished, type ExerciseRunnerProps } from "./exerciseFinish";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Languages } from "lucide-react";
import ExerciseCard, { Prompt, Support, Work } from "./exerciseCard";
import { DialogLine, DialogList } from "./dialogLines";
import { FeedbackPanel } from "./evaluatedFrame";
import Exercise from "@/interface/features/Exercise";
import { creditExercise } from "./creditExercise";
import { useLineAudio } from "./lineAudio";
import LineAudioButton, { ICON_BTN } from "./lineAudioButton";
import { HintSlot, CheckRow } from "./hintSlot";

type ReadingContent = { speakers: { id: string; name: string }[]; lines: { speakerId: string; text: string; translation?: string | null; audioIndex: number | null }[] };

export default function ReadingExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const content = exercise.content as ReadingContent | undefined;
    const [shown, setShown] = useState<Record<number, boolean>>({});
    const [done, setDone] = useState(false);
    const startTimeRef = useRef<number>(performance.now());
    useFinished(done, onFinished);
    const audio = useLineAudio(exercise);

    useEffect(() => { setShown({}); setDone(false); startTimeRef.current = performance.now(); }, [exercise]);

    if (!content?.lines?.length) return null;
    const names = Object.fromEntries(content.speakers.map((s) => [s.id, s.name]));
    const multi = content.speakers.length > 1;

    // Reading has nothing to check: finishing it earns the point.
    const finish = () => {
        setDone(true);
        creditExercise(exercise, 1, Math.round(performance.now() - startTimeRef.current), false, 1);
    };

    return (
        <ExerciseCard type="reading">
            <Prompt label={t("question")} text={exercise.question} />
            <Support label={t("textSupport")}>{exercise.text_support}</Support>
            <HintSlot />
            <Work>
                <DialogList>
                    {content.lines.map((line, i) => (
                        <DialogLine key={i} who={multi ? names[line.speakerId] : undefined} text={line.text} translation={shown[i] ? line.translation : null}
                            controls={<>
                                <LineAudioButton audio={audio} line={line} label={t("readingLinePlay", { n: i + 1 })} />
                                {line.translation && (
                                    <button type="button" className={ICON_BTN} aria-pressed={!!shown[i]}
                                        title={shown[i] ? t("hideTranslation") : t("showTranslation")}
                                        aria-label={shown[i] ? t("hideTranslation") : t("showTranslation")}
                                        onClick={() => setShown((s) => ({ ...s, [i]: !s[i] }))}>
                                        <Languages size={18} />
                                    </button>
                                )}
                            </>} />
                    ))}
                </DialogList>
                {!done
                    ? <CheckRow className="items-end"><button type="button" className="btn btn-primary" onClick={finish}>{t("readingDone")}</button></CheckRow>
                    : <FeedbackPanel correct><p>{t("readingDoneMessage")}</p></FeedbackPanel>}
            </Work>
            {audio.toast}
        </ExerciseCard>
    );
}
