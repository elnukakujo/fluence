"use client";

import { useFinished, type ExerciseRunnerProps } from "./exerciseFinish";
import type Exercise from "@/interface/features/Exercise";
import { useEffect, useState } from "react";
import { useRef } from "react";
import ExerciseCard, { Support, Work } from "./exerciseCard";
import { FeedbackPanel } from "./evaluatedFrame";
import { scriptLang } from "@/components/ui/richText";
import { useTranslations } from "next-intl";
import { creditExercise } from "./creditExercise";
import shuffle from 'lodash/shuffle';
import ElementMediaCard from "@/components/elements/elementMediaCard";
import MissingContentNotice from "./missingContentNotice";
import { HintSlot } from "./hintSlot";

type Item = {
    value: string;
    column: number;
};

export default function MatchingExercise({ exercise, onFinished }: Omit<ExerciseRunnerProps, "gaveUp">) {
    const t = useTranslations("exercises");
    const content = exercise.content as { pairs: [string, string][] } | null;
    const text_support = exercise.text_support || "";

    const pairs: Item[][] = (content?.pairs ?? [["", ""]]).map(row =>
        row.map((value, colIndex) => ({ value, column: colIndex }))
    );

    const [remainingPairs, setRemainingPairs] = useState<Item[][]>(pairs);

    const numColumns = pairs[0].length;

    const [shuffledPairs, setShuffledPairs] = useState<Item[][]>([]);
    const startTimeRef = useRef<number>(performance.now());

    useEffect(() => {
        // Shuffle each column independently
        const shuffledColumns = Array.from({ length: numColumns }, (_, colIndex) => {
            const column = pairs.map(row => row[colIndex]);
            return shuffle(column); // lodash shuffle
        });

        // Reconstruct rows from shuffled columns
        const newPairs: Item[][] = pairs.map((_, rowIndex) =>
            shuffledColumns.map(column => column[rowIndex])
        );

        setShuffledPairs(newPairs);
        setRemainingPairs(pairs);
        setAttempts(3);
        setSelection([]);
        setMatchOrder(new Map());
        setIsSuccess(false);
        startTimeRef.current = performance.now();
    }, [exercise]);

    const [attempts, setAttempts] = useState<number>(3);
    const [selection, setSelection] = useState<Array<Item>>([]);
    const [matchOrder, setMatchOrder] = useState<Map<string, number>>(new Map());
    const [shake, setShake] = useState<boolean>(false);

    if (!content) return <MissingContentNotice />;

    const itemKey = (item: Item) => `${item.column}:${item.value}`;

    const handleClick = (item: Item) => {
        // Remove old selection from the same column
        const updatedSelection = selection.filter(sel => sel.column !== item.column);

        const newSelection = [...updatedSelection, item];

        // Build string from values
        const newSelectionString = newSelection.map(sel => sel.value).join('');

        // Check against full pairs and partial prefixes
        const matchedPair = remainingPairs.find(pair =>
            pair.map(p => p.value).join('') === newSelectionString
        );
        const isFullMatch = !!matchedPair;

        const isPartialMatch = remainingPairs.some(pair =>
            pair.map(p => p.value).join('').startsWith(newSelectionString)
        );
        if (isFullMatch && matchedPair) {
            if (remainingPairs.length === 1) {
                setIsSuccess(true);
            }
            // Remove the full matched pair from remainingPairs
            setRemainingPairs(prevRemaining =>
                prevRemaining.filter(pair => pair.map(p => p.value).join('') !== newSelectionString)
            );
            setMatchOrder(prev => {
                const next = new Map(prev);
                const order = next.size;
                matchedPair.forEach(p => next.set(itemKey(p), order));
                return next;
            });
            setSelection([]);
        } else if (isPartialMatch) {
            setSelection(newSelection);
        } else {
            setAttempts(prev => prev - 1);
            setSelection([]);
            setShake(true);
            setTimeout(() => setShake(false), 300);
        }
    };

    const [isSuccess, setIsSuccess] = useState<boolean>(false);
    useFinished(isSuccess || attempts < 0, onFinished);

    useEffect(() => {
        if (isSuccess) {
            const duration_ms = Math.round(performance.now() - startTimeRef.current);
            creditExercise(exercise, 1, duration_ms, false, 4 - attempts, pairs.map(() => 1), { passed: true });
        };
    }, [isSuccess, exercise]);

    return (
        <ExerciseCard type="matching" attempts={Math.min(3, Math.max(0, 3 - attempts))}>
            <Support label={t("textSupport")}>{text_support}</Support>
            <ElementMediaCard element={exercise}/>
            <HintSlot />
            <Work>
                {(!isSuccess && attempts > 0) &&
                    <section className={`mt ${shake ? 'animate-shake' : ''}`}>
                        {Array.from({ length: numColumns }, (_, colIndex) => (
                            <div key={colIndex} className="col">
                                {shuffledPairs.map((row, rowIndex) => {
                                    const item = row[colIndex];
                                    const isSelected = selection.includes(item);
                                    const order = matchOrder.get(itemKey(item));
                                    const isMatched = order !== undefined;
                                    return (
                                        <button
                                            type="button" key={rowIndex} onClick={() => handleClick(item)} lang={scriptLang(item.value)}
                                            className="opt" aria-pressed={isSelected} data-v={isMatched ? "ok" : undefined}
                                            disabled={isMatched || selection.map(sel => sel.column).includes(colIndex) || attempts < 0}
                                        >
                                            <span>{item.value}</span>
                                            {isMatched && <span className="num" aria-label={String(order! + 1)}>{order! + 1}</span>}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </section>
                }

                {attempts <= 2 && attempts > 0 && !isSuccess && (
                    <FeedbackPanel correct={false}><p>{t("attemptsLeftMatching", { attempts })}</p></FeedbackPanel>
                )}

                {attempts < 0 && (
                    <FeedbackPanel correct={false}>
                        <p>{t("outOfAttempts")}</p>
                        <ul className="xc-solution">
                            {pairs.map((pair, index) => (
                                <li key={index}>{pair.map(item => item.value).join(' - ')}</li>
                            ))}
                        </ul>
                    </FeedbackPanel>
                )}

                {isSuccess && (
                    <FeedbackPanel correct><p>{t("wellDone")}</p></FeedbackPanel>
                )}
            </Work>
        </ExerciseCard>
    );
}
