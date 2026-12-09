import { STUDY } from "@/shared/studyConstants";
import type { RecallGrade } from "@/components/ui/buttons/recallGradeButtons";
import { TIER_LEARNING_DIFFICULTY } from "@/utils/cardTier";
import type Vocabulary from "@/interface/features/Vocabulary";
import type Calligraphy from "@/interface/features/Calligraphy";
import type Exercise from "@/interface/features/Exercise";
import type Grammar from "@/interface/features/Grammar";

/** Best grade (score sent) allowed after 0, 1 or 2 hints. TODO(user) stand-ins. */
export const HINT_CAPS = STUDY.hints.caps;
export const FAST_MS = STUDY.hints.fastMs;
export const SLOW_MS = STUDY.hints.slowMs;

/** The shape of an answer: its first character and one blank per other character (spaces ignored).
 *  Empty for a one-character answer: showing its first character would be the answer itself (猫). */
export function shapeHint(answer: string): string {
    const chars = [...answer.replace(/\s+/g, "")];
    return chars.length > 1 ? [chars[0], ...chars.slice(1).map(() => "_")].join(" ") : "";
}

/** An example sentence as a hint. The answer being the translation, the sentence is shown as written; the answer being the word,
 *  the word is blanked and the sentence's translation shown. null when there is no example. */
export function contextHint(sentence: { text?: string; translation?: string } | undefined, word: string, answerIs: "word" | "translation"): string | null {
    if (!sentence?.text) return null;
    if (answerIs === "translation") return sentence.text;
    const blanked = word ? sentence.text.split(word).join("___") : sentence.text;
    return sentence.translation ? `${blanked} — ${sentence.translation}` : blanked;
}

/** The grade that matches how the card went: hints first, then the time taken to flip. Only a suggestion; the user decides. */
export function suggestedGrade(ms: number, hintLevel: number): RecallGrade {
    if (hintLevel >= 2) return "hard";
    if (hintLevel === 1) return "good";
    return ms < FAST_MS ? "easy" : ms < SLOW_MS ? "good" : "hard";
}

/** The kinds of hint the learner can ask for (RC-25). No lesson: the card's header has it. */
export type HintType = "shape" | "phonetic" | "example" | "wordType" | "strokes" | "shapeMeaning" | "grammar" | "relatedVocabulary" | "relatedCharacters";
/** One thing a card can give: `value` is what is revealed; `length` marks a one-character answer (no shape to show); `strokes` / `radical` let the tray say it in the learner's language. */
export type HintOption = { type: HintType; value: string; length?: number; strokes?: number; radical?: string };
/** What the card's front already shows at this tier: a hint must never repeat it. */
export interface Shown { detail: boolean; example: boolean }

/** The hints a card can give, in the menu's order; a hint the card already shows is left out, and a card with nothing new has none (so no Hint button).
 *  The one source of both the menu and the revealed text, so they cannot disagree. */
export function hintOptions(card: Vocabulary | Calligraphy, shown: Shown): HintOption[] {
    const out: (HintOption | null)[] = [];
    if ("word" in card) {
        const w = card.word, back = card.side === "back";
        const answer = (back ? w.word : w.translation) ?? "";
        const len = [...answer.replace(/\s+/g, "")].length;
        const context = shown.example ? null : contextHint(card.example_sentences?.[0], w.word ?? "", back ? "word" : "translation");
        out.push(
            shapeHint(answer) ? { type: "shape", value: shapeHint(answer) } : len === 1 ? { type: "shape", value: "", length: 1 } : null,
            back && w.phonetic && !shown.detail ? { type: "phonetic", value: w.phonetic } : null,
            context ? { type: "example", value: context } : null,
            w.word_type && !(shown.detail && !back) ? { type: "wordType", value: w.word_type } : null,       // the front's chips already say the type when detail is shown
        );
    } else {
        const c = card.character;
        const radical = c.radical && !c.key_radical ? c.radical : undefined;
        out.push(
            !shown.detail && (c.strokes || radical) ? { type: "strokes", value: [c.strokes, radical].filter(Boolean).join(" · "), strokes: c.strokes || undefined, radical } : null,
            c.phonetic && !shown.detail ? { type: "phonetic", value: c.phonetic } : null,
            shapeHint(c.meaning ?? "") ? { type: "shapeMeaning", value: shapeHint(c.meaning ?? "") } : null,
        );
    }
    return out.filter((o): o is HintOption => !!o);
}

/** The hints of an exercise: the types that have something behind them. A hard grammar is already open under the card (RC-22), so its sheet is no hint.
 *  `grammars` null = not loaded yet: the sheet counts as offered. */
export function exerciseHintOptions(ex: Exercise, grammars: Grammar[] | null): { type: HintType }[] {
    const hard = (g: Grammar) => ((g as { difficulty?: number }).difficulty ?? 0) > TIER_LEARNING_DIFFICULTY;
    const sheets = grammars ? grammars.filter((g) => !hard(g)).length : (ex.related_grammar ?? []).length;
    const out: ({ type: HintType } | null)[] = [
        sheets > 0 ? { type: "grammar" } : null,
        (ex.related_vocabulary ?? []).length > 0 ? { type: "relatedVocabulary" } : null,
        (ex.related_calligraphy ?? []).length > 0 ? { type: "relatedCharacters" } : null,
    ];
    return out.filter((o): o is { type: HintType } => !!o);
}

const API_NAME: Record<HintType, string> = {
    shape: "shape", phonetic: "phonetic", example: "example", wordType: "word_type", strokes: "strokes", shapeMeaning: "shape_meaning",
    grammar: "grammar", relatedVocabulary: "vocabulary", relatedCharacters: "calligraphy",
};
/** The name the server knows a hint type by (`hints` on the score routes). The server decides what it costs; the client only previews. */
export const hintApiName = (type: HintType) => API_NAME[type];
/** The element kind an exercise hint lowers (server side too): the vocabulary hint the credited vocabulary, the grammar sheet the grammar, the characters hint the calligraphy. */
export const EXERCISE_HINT_KIND = { grammar: "grammar", relatedVocabulary: "vocabulary", relatedCharacters: "calligraphy" } as const;
/** The list posted with an answer: the types taken; an assisted multiple-choice answer with none is `any` (one step of every kind). A plain flip is `[]`. */
export const hintsToPost = (taken: readonly HintType[], assisted = false): string[] => (taken.length ? taken.map(hintApiName) : assisted ? ["any"] : []);

/** Hints counted for the grade (cards): the types taken; a multiple-choice answer given with help counts as one. All cost the same; the best grade stops at the last cap (`HINT_CAPS`). */
export const hintCount = (taken: readonly unknown[], assisted: boolean) => Math.max(taken.length, assisted ? 1 : 0);
