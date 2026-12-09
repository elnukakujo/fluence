"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Modal from "@/components/ui/dialogs/modal";
import HintRow from "@/components/elements/hintRow";
import HintTray, { type TrayRow } from "@/components/elements/hintTray";
import GrammarCard from "@/components/elements/grammarCard";
import { getGrammarById } from "@/api/grammar";
import { getVocabularyById } from "@/api/vocabulary";
import { getCalligraphyById } from "@/api/calligraphy";
import { hintsTaken, takeHint } from "./creditExercise";
import { exerciseHintOptions, type HintType } from "@/utils/cardHints";
import { TIER_LEARNING_DIFFICULTY } from "@/utils/cardTier";
import type Exercise from "@/interface/features/Exercise";
import type Grammar from "@/interface/features/Grammar";
import type Vocabulary from "@/interface/features/Vocabulary";
import type Calligraphy from "@/interface/features/Calligraphy";

/** RC-25: the Hint of an exercise, the same menu as on a vocabulary or calligraphy card. The learner picks one of up to three types: the grammar sheet, the related vocabulary, the related characters.
 *  Each lowers the gain of the credited elements of its own kind only (the server decides, `creditExercise` sends the types); reading a taken hint again is free.
 *  Vocabulary and characters show in the tray under the row; the grammar sheet never does (it can be long): the tray holds one line and "Read the full sheet" opens it in a dialog that scrolls.
 *  No button when nothing is on offer (an exercise linked to nothing, or only to a hard grammar already open under the card, RC-22). `trailing` (Edit, Delete) shares the row. */
export default function ExerciseHint({ exercise, trailing }: { exercise: Exercise; trailing?: React.ReactNode }) {
    const t = useTranslations("exercises");
    const tEl = useTranslations("elements");
    const id = exercise.id!;
    const [taken, setTaken] = useState<HintType[]>(() => hintsTaken(id));
    const [sheet, setSheet] = useState(false);
    const [vocabularies, setVocabularies] = useState<Vocabulary[] | null>(null);
    const [calligraphies, setCalligraphies] = useState<Calligraphy[] | null>(null);
    const [grammars, setGrammars] = useState<Grammar[] | null>(null);      // loaded up front: which sheets the card already shows decides what is on offer
    const gramKey = (exercise.related_grammar ?? []).join(",");
    const sheets = grammars?.filter((g) => ((g as { difficulty?: number }).difficulty ?? 0) <= TIER_LEARNING_DIFFICULTY) ?? [];
    const options = exerciseHintOptions(exercise, grammars);

    useEffect(() => { setTaken(hintsTaken(id)); setSheet(false); setVocabularies(null); setCalligraphies(null); }, [id]);
    useEffect(() => {
        let stale = false;
        Promise.all((exercise.related_grammar ?? []).map((g) => getGrammarById(g).catch(() => null))).then((r) => { if (!stale) setGrammars(r.filter(Boolean) as Grammar[]); });
        return () => { stale = true; };
    }, [gramKey]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {      // what a taken hint shows is fetched once it is taken, never before
        const all = <T,>(list: string[] | undefined, get: (x: string) => Promise<T>) => Promise.all((list ?? []).map((x) => get(x).catch(() => null))).then((r) => r.filter(Boolean) as T[]);
        let stale = false;
        if (taken.includes("relatedVocabulary") && !vocabularies) all(exercise.related_vocabulary, getVocabularyById).then((r) => { if (!stale) setVocabularies(r); });
        if (taken.includes("relatedCharacters") && !calligraphies) all(exercise.related_calligraphy, getCalligraphyById).then((r) => { if (!stale) setCalligraphies(r); });
        return () => { stale = true; };
    }, [taken, vocabularies, calligraphies]); // eslint-disable-line react-hooks/exhaustive-deps

    const pick = (type: HintType) => {
        setTaken([...takeHint(id, type)]);
        if (type === "grammar") setSheet(true);      // the sheet opens at once; reading it again later is free
    };
    const row = (type: HintType): TrayRow => {
        if (type === "grammar") return { type, note: tEl("hintNoteGrammar"), value: tEl("hintSheetLine", { titles: sheets.map((g) => g.title).join(", ") }), onAction: () => setSheet(true) };
        if (type === "relatedVocabulary") return { type, note: tEl("hintNoteVocabulary"), value: !vocabularies ? t("tipLoading") : (
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{vocabularies.map((v) => (
                <li key={v.id} className="flex flex-wrap items-baseline gap-x-3"><strong>{v.word.word}</strong>{v.word.phonetic && <span className="text-muted">{v.word.phonetic}</span>}<span>{v.word.translation}</span></li>))}</ul>) };
        return { type, note: tEl("hintNoteCalligraphy"), value: !calligraphies ? t("tipLoading") : (
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{calligraphies.map((c) => (
                <li key={c.id} className="flex flex-wrap items-baseline gap-x-3"><strong className="text-xl">{c.character.character}</strong>{c.character.phonetic && <span className="text-muted">{c.character.phonetic}</span>}{c.character.meaning && <span>{c.character.meaning}</span>}</li>))}</ul>) };
    };
    return (
        <div className="flex flex-col gap-2">
            <HintRow scope="exercise" options={options} taken={taken} count={taken.length} lastTaken={taken[taken.length - 1]} onPick={pick} trailing={trailing} />
            <HintTray rows={taken.filter((x) => options.some((o) => o.type === x)).map(row)} newest={taken[taken.length - 1]} />
            {sheet && (
                <Modal title={t("hintTitle")} subtitle={t("hintSubtitle")} onClose={() => setSheet(false)} wide>
                    <div className="flex flex-col gap-5">
                        {sheets.map((g) => (
                            <section key={g.id} className="flex flex-col gap-2" aria-label={t("grammarSheet", { title: g.title })}>
                                <h3 className="font-medium">{t("grammarSheet", { title: g.title })}</h3>
                                <GrammarCard grammar={g} />
                            </section>
                        ))}
                    </div>
                </Modal>
            )}
        </div>
    );
}
