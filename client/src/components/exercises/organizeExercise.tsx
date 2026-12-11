"use client";

import { type ExerciseRunnerProps } from "./exerciseFinish";
import { useAttemptScoring } from "./useAttemptScoring";
import { useEffect, useState } from "react";
import ExerciseCard, { Support, Work } from "./exerciseCard";
import { scriptLang } from "@/components/ui/richText";
import shuffle from 'lodash/shuffle';
import { useTranslations } from "next-intl";


import { evaluateText } from "@/api/process";
import { getExerciseLevel } from "@/utils/speech_levels";
import ElementMediaCard from "@/components/elements/elementMediaCard";
import MissingContentNotice from "./missingContentNotice";
import { CheckButton } from "./evaluatedFrame";
import FeedbackNote from "./feedbackNote";
import { HintSlot, CheckRow } from "./hintSlot";

export default function OrganizeExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const content = exercise.content as { items: string[]; answer_order: number[] } | null;
    const items = content?.items ?? [];
    const correctOrder = (content?.answer_order ?? []).map(i => items[i]);
    const answer = correctOrder.join(' ');
    const text_support = exercise.text_support || "";

    const { attempts, correct, submit, miss } = useAttemptScoring(exercise, onFinished);
    const hasFeedback = correct || attempts > 0;

    const [wordsToOrganize, setWordsToOrganize] = useState<string[]>([]);

    const [userAnswer, setUserAnswer] = useState<Array<{ word: string; sourceIndex: number }>>([]);

    const [currentLevel, setCurrentLevel] = useState<{ label: string; description: string, stars: string } | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

    useEffect(() => {
        setWordsToOrganize(shuffle(items));
        setUserAnswer([]);
        setFeedbackMessage(null);
    }, [exercise]);

    if (!content) return <MissingContentNotice />;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        evaluateText(exercise.id!, userAnswer.map(item => item.word).join(' ')).then((result) => {
            setFeedbackMessage(result.feedback);
            setCurrentLevel(getExerciseLevel("organize", result.score, t));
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

    const shownAnswer = scriptLang(answer) ? correctOrder.join("") : answer;   // CJK is written without spaces
    const open = !correct && attempts < 3;
    return (
        <ExerciseCard type="organize" attempts={attempts} onSubmit={handleSubmit}>
            <Support label={t("textSupport")}>{text_support}</Support>
            <ElementMediaCard element={exercise}/>
            <HintSlot />
            <Work>
                {open && (
                    <>
                        <section>
                            <p className="lbl">{t("wordsToOrganize")}</p>
                            <div className="tiles">
                                {wordsToOrganize.map((word, index) => {
                                    const isSelected = userAnswer.some(item => item.sourceIndex === index);
                                    return (
                                        <button
                                            type="button" key={index} lang={scriptLang(word)} className="tile" aria-pressed={isSelected}
                                            onClick={() => setUserAnswer(prev => isSelected ? prev.filter(item => item.sourceIndex !== index) : [...prev, { word, sourceIndex: index }])}
                                        >
                                            {word.trim()}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                        <section>
                            <p className="lbl">{t("yourAnswer")}</p>
                            <div className="slot" data-ph={t("organizePlaceholder")} data-v={hasFeedback && !correct ? "ko" : undefined}>
                                {userAnswer.map((item, index) => (
                                    <button type="button" key={index} lang={scriptLang(item.word)} className="tile sel" onClick={() => setUserAnswer(prev => prev.filter((_, i) => i !== index))}>
                                        {item.word}
                                    </button>
                                ))}
                            </div>
                        </section>
                        <CheckRow><CheckButton label={t("checkAnswers")} loading={isLoading} /></CheckRow>
                    </>
                )}
                {hasFeedback && currentLevel && (
                    <FeedbackNote verdict={correct ? "correct" : "wrong"} headline={correct ? t("correct") : t("someAnswersIncorrect", { attempt: attempts })} message={feedbackMessage} level={currentLevel}
                        reveal={attempts >= 3 && !correct ? { label: t("correctAnswer"), value: shownAnswer } : null} />
                )}
            </Work>
        </ExerciseCard>
    );
}
