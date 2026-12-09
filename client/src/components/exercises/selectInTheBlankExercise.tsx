"use client";

import { type ExerciseRunnerProps } from "./exerciseFinish";
import { useAttemptScoring } from "./useAttemptScoring";
import { useEffect, useState } from "react";
import Markdown from "@/components/ui/markdown";
import { useTranslations } from "next-intl";
import shuffle from 'lodash/shuffle';
import ElementMediaCard from "@/components/elements/elementMediaCard";
import MissingContentNotice from "./missingContentNotice";
import { HintSlot, CheckRow } from "./hintSlot";

export default function SelectInTheBlankExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const content = exercise.content as { segments: string[]; blanks: { options?: string[]; answer: string }[] } | null;
    const text_support = exercise.text_support || "";
    const segments = content?.segments ?? [];
    const blanks = content?.blanks ?? [];
    const correctAnswers = blanks.map(b => b.answer);
    // Word bank: union of all options across blanks, falling back to the correct answers
    const allOptions = blanks.some(b => b.options && b.options.length > 0)
        ? blanks.flatMap(b => b.options ?? [b.answer])
        : correctAnswers;

    const [wordBank, setWordBank] = useState<string[]>([]);
    const [filledAnswers, setFilledAnswers] = useState<(string | null)[]>(Array(blanks.length).fill(null));
    const { attempts, correct, submit, miss } = useAttemptScoring(exercise, onFinished);

    useEffect(() => {
        setWordBank(shuffle(allOptions));
        setFilledAnswers(Array(blanks.length).fill(null));
    }, [exercise]);

    if (!content) return <MissingContentNotice />;

    // Next unfilled blank index
    const nextBlank = filledAnswers.findIndex(a => a === null);

    const handleWordClick = (word: string, wordIdx: number) => {
        if (attempts >= 3) return; // No more attempts allowed
        if (nextBlank === -1) return;
        setFilledAnswers(prev => {
            const next = [...prev];
            next[nextBlank] = word;
            return next;
        });
        setWordBank(prev => prev.filter((_, i) => i !== wordIdx));
    };

    const handleBlankClick = (blankIdx: number) => {
        if (attempts >= 3) return; // No more attempts allowed
        if (correct) return;
        const word = filledAnswers[blankIdx];
        if (!word) return;
        setFilledAnswers(prev => {
            const next = [...prev];
            next[blankIdx] = null;
            return next;
        });
        setWordBank(prev => [...prev, word]);
    };

    const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        const parts = filledAnswers.map((ans, idx) => (ans === correctAnswers[idx] ? 1 : 0));
        if (parts.every((p) => p === 1)) {
            submit(1, { parts });
        } else if (attempts >= 2) {
            submit(0, { final: true, parts }); // the third miss: the blanks it got right still credit their elements
        } else {
            miss();
        }
    };

    const renderSegmentText = (part: string, key: string) => {
        return part.split("\n").flatMap((piece, j) => j === 0
            ? [<span key={`${key}-${j}`}>{piece}</span>]
            : [<hr key={`${key}-${j}-hr`} className="index-divider w-full my-2" />, <span key={`${key}-${j}`}>{piece}</span>]
        );
    };

    const renderSegments = () => {
        return segments.flatMap((part, i) => {
            if (i === segments.length - 1) return renderSegmentText(part, `t-${i}`);
            const idx = i;
            const filled = filledAnswers[idx];
            return [
                ...renderSegmentText(part, `t-${i}`),
                <button
                    type="button"
                    key={`blank-${idx}`}
                    onClick={() => handleBlankClick(idx)}
                    className={`inline-block min-w-12 mx-1 px-2 border-b-2 text-center ${correct
                        ? 'border-success text-success'
                        : 'border-border'
                    } ${filled ? 'cursor-pointer' : 'cursor-default'}`}
                >
                    {filled ?? '    '}
                </button>
            ];
        });
    };

    return (
        <form className="card flex flex-col space-y-4" onSubmit={handleSubmit}>
            {text_support.trim() !== "" && (
                <section>
                    <h3>{t("textSupportColon")}</h3>
                    <Markdown>{text_support}</Markdown>
                </section>
            )}
            <ElementMediaCard element={exercise}/>
            <HintSlot />

            {wordBank && <section className="index-divider">
                <h3>{t("wordBank")}</h3>
                <div className="flex flex-wrap gap-2">
                    {wordBank.map((word, i) => (
                        <button
                            type="button"
                            key={i}
                            onClick={() => handleWordClick(word, i)}
                            className="chip"
                        >
                            {word}
                        </button>
                    ))}
                </div>
            </section>}

            <div className="flex flex-col space-y-2">
                {renderSegments()}
            </div>

            {!correct && attempts < 3 && (
                <CheckRow>
                    <button
                        type="submit"
                        className="btn btn-primary"
                    >
                        <p>{t("checkAnswers")}</p>
                    </button>
                </CheckRow>
            )}

            {attempts > 0 && (
                <div className={`card mt-4 ${correct ? 'border-success/30 bg-success/10 text-success' : 'border-danger/30 bg-danger/10 text-danger'}`}>
                    {correct ? (
                        <>
                            <p>{t("wellDone")}</p>
                            <p>{t("correctAnswers")}</p>
                            <div className="flex flex-row gap-2">
                                {correctAnswers.map((ans, i) => (
                                    <span key={i} className="badge">{ans}</span>
                                ))}
                            </div>
                        </>
                    ) : (
                        <p>{t("someAnswersIncorrect", { attempt: attempts })}</p>
                    )}
                    {attempts >= 3 && !correct && (
                        <div className="mt-2">
                            <p className="font-medium">{t("correctAnswersLabel")}</p>
                            <div className="flex gap-2 mt-1">
                                {correctAnswers.map((ans, i) => (
                                    <span key={i} className="badge">{ans}</span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </form>
    );
}
