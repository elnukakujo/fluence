"use client";

import { type ExerciseRunnerProps } from "./exerciseFinish";
import { useAttemptScoring } from "./useAttemptScoring";
import { useEffect, useState } from "react";
import ExerciseCard, { Support, Work } from "./exerciseCard";
import BlankText from "./blankText";
import { FeedbackPanel } from "./evaluatedFrame";
import { scriptLang } from "@/components/ui/richText";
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

    const [wordBank, setWordBank] = useState<{ word: string; used: boolean }[]>([]);
    const [filledAnswers, setFilledAnswers] = useState<(string | null)[]>(Array(blanks.length).fill(null));
    const { attempts, correct, submit, miss } = useAttemptScoring(exercise, onFinished);

    useEffect(() => {
        setWordBank(shuffle(allOptions).map((word) => ({ word, used: false })));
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
        setWordBank(prev => prev.map((w, i) => (i === wordIdx ? { ...w, used: true } : w)));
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
        setWordBank(prev => { const at = prev.findIndex((w) => w.used && w.word === word); return prev.map((w, i) => (i === at ? { ...w, used: false } : w)); });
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

    const gap = (idx: number) => {
        const filled = filledAnswers[idx];
        const wrong = attempts > 0 && !correct && filled !== correctAnswers[idx];
        const v = correct ? "ok" : attempts > 0 ? (wrong ? "ko" : "ok") : idx === nextBlank ? "act" : undefined;
        return (
            <>
                <button type="button" className="gp" data-v={v} aria-label={t("blankN", { n: idx + 1 })} onClick={() => handleBlankClick(idx)} disabled={correct || attempts >= 3}>
                    {filled ?? "\u00a0"}
                </button>
                {wrong && attempts >= 3 && <span className="exp">→ {correctAnswers[idx]}</span>}
            </>
        );
    };

    return (
        <ExerciseCard type="select_in_the_blank" attempts={attempts} onSubmit={handleSubmit}>
            <Support label={t("textSupportColon")}>{text_support}</Support>
            <ElementMediaCard element={exercise}/>
            <HintSlot />
            <Work>
                <section>
                    <p className="lbl">{t("wordBank")}</p>
                    <div className="tiles">
                        {wordBank.map(({ word, used }, i) => (
                            <button type="button" key={i} className="tile" lang={scriptLang(word)} aria-pressed={used} disabled={used || correct || attempts >= 3} onClick={() => handleWordClick(word, i)}>{word}</button>
                        ))}
                    </div>
                </section>
                <BlankText segments={segments} answers={correctAnswers} renderGap={gap} />
                {!correct && attempts < 3 && (
                    <CheckRow><button type="submit" className="btn btn-primary">{t("checkAnswers")}</button></CheckRow>
                )}
                {attempts > 0 && (
                    <FeedbackPanel correct={correct}>
                        <p>{correct ? t("wellDone") : t("someAnswersIncorrect", { attempt: attempts })}</p>
                        {(correct || attempts >= 3) && <div><p className="lbl">{correct ? t("correctAnswers") : t("correctAnswersLabel")}</p><div className="xc-solution">{correctAnswers.join(", ")}</div></div>}
                    </FeedbackPanel>
                )}
            </Work>
        </ExerciseCard>
    );
}
