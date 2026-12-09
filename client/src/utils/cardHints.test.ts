import { describe, expect, it } from "vitest";
import { HINT_CAPS, contextHint, shapeHint, suggestedGrade } from "./cardHints";

describe("shapeHint", () => {
    it("gives the first character and one blank per remaining character", () => {
        expect(shapeHint("cat")).toBe("c _ _");
        expect(shapeHint("你好")).toBe("你 _");
        expect(shapeHint("猫")).toBe("");      // one character: the hint would be the answer
        expect(shapeHint("  ")).toBe("");
    });
    it("ignores spaces inside the answer", () => expect(shapeHint("ice cream")).toBe("i _ _ _ _ _ _ _"));
});

describe("contextHint", () => {
    const sentence = { text: "猫在睡觉", translation: "The cat sleeps." };
    it("when the answer is the translation, the example is shown as written", () => expect(contextHint(sentence, "猫", "translation")).toBe("猫在睡觉"));
    it("when the answer is the word, it is blanked in the sentence next to the sentence's translation", () => {
        expect(contextHint(sentence, "猫", "word")).toBe("___在睡觉 — The cat sleeps.");
        expect(contextHint({ text: "abc", translation: "t" }, "猫", "word")).toBe("abc — t");
    });
    it("no example, no hint", () => {
        expect(contextHint(undefined, "猫", "word")).toBeNull();
        expect(contextHint({ translation: "x" }, "猫", "translation")).toBeNull();
    });
});

describe("grade caps and suggestion", () => {
    it("each hint level caps the best grade", () => expect(HINT_CAPS).toEqual([1, 0.75, 0.5]));
    it("suggests from hints first, then from the time taken", () => {
        expect(suggestedGrade(500, 2)).toBe("hard");
        expect(suggestedGrade(500, 1)).toBe("good");
        expect(suggestedGrade(2999, 0)).toBe("easy");
        expect(suggestedGrade(3000, 0)).toBe("good");
        expect(suggestedGrade(9999, 0)).toBe("good");
        expect(suggestedGrade(10000, 0)).toBe("hard");
    });
});

import { exerciseHintOptions, hintCount, hintOptions } from "./cardHints";

const voc = (side: "front" | "back", w: Record<string, unknown> = {}, ex = true) =>
    ({ id: "v", side, example_sentences: ex ? [{ text: "猫咪在睡觉", translation: "The cat sleeps." }] : [], word: { word: "猫咪", translation: "cat", phonetic: "māo", word_type: "noun", ...w } }) as never;
const types = (o: { type: string }[]) => o.map((x) => x.type);
const none = { detail: false, example: false };

describe("hintOptions: vocabulary", () => {
    it("front: shape, example, word type in the menu order; never the lesson", () => {
        expect(types(hintOptions(voc("front"), none))).toEqual(["shape", "example", "wordType"]);
    });
    it("back: shape, phonetic, example, word type", () => {
        expect(types(hintOptions(voc("back"), none))).toEqual(["shape", "phonetic", "example", "wordType"]);
    });
    it("repeat rule: what the front already shows is not offered", () => {
        expect(types(hintOptions(voc("front"), { detail: true, example: true }))).toEqual(["shape"]);
        expect(types(hintOptions(voc("back"), { detail: true, example: false }))).toEqual(["shape", "example", "wordType"]);
    });
    it("a one-character answer gives its length instead of a shape; nothing new = no options", () => {
        const [o] = hintOptions(voc("front", { translation: "x" }, false), none);
        expect(o).toMatchObject({ type: "shape", value: "", length: 1 });
        expect(hintOptions(voc("front", { translation: "", word_type: undefined }, false), none)).toEqual([]);
    });
    it("values are what is revealed", () => {
        const o = Object.fromEntries(hintOptions(voc("back"), none).map((x) => [x.type, x.value]));
        expect(o).toMatchObject({ shape: "猫 _", phonetic: "māo", example: "___在睡觉 — The cat sleeps.", wordType: "noun" });
    });
});

describe("hintOptions: calligraphy", () => {
    const call = (c: Record<string, unknown> = {}) => ({ id: "c", character: { character: "游", meaning: "swim", phonetic: "yóu", strokes: 12, radical: "氵", ...c } }) as never;
    it("strokes (radical unless its tile is shown), phonetic, shape of the meaning", () => {
        const o = hintOptions(call(), none);
        expect(types(o)).toEqual(["strokes", "phonetic", "shapeMeaning"]);
        expect(o[0].value).toBe("12 · 氵");
        expect(hintOptions(call({ key_radical: { id: "k" } }), none)[0].value).toBe("12");
    });
    it("details shown on the front: only the shape of the meaning; a one-letter meaning: none", () => {
        expect(types(hintOptions(call(), { detail: true, example: false }))).toEqual(["shapeMeaning"]);
        expect(hintOptions(call({ meaning: "x" }), { detail: true, example: false })).toEqual([]);
    });
});

describe("exerciseHintOptions", () => {
    const ex = (o: Record<string, string[]>) => ({ id: "e", related_grammar: [], related_vocabulary: [], related_calligraphy: [], ...o }) as never;
    it("one option per kind that is linked, grammar first", () => {
        expect(types(exerciseHintOptions(ex({ related_grammar: ["g"], related_vocabulary: ["v"], related_calligraphy: ["c"] }), [{ id: "g", difficulty: 0.2 } as never]))).toEqual(["grammar", "relatedVocabulary", "relatedCharacters"]);
    });
    it("a hard grammar is already open under the card: not offered; nothing linked: nothing", () => {
        expect(types(exerciseHintOptions(ex({ related_grammar: ["g"], related_vocabulary: ["v"] }), [{ id: "g", difficulty: 0.9 } as never]))).toEqual(["relatedVocabulary"]);
        expect(exerciseHintOptions(ex({}), [])).toEqual([]);
    });
    it("grammars not loaded yet count as offered", () => expect(types(exerciseHintOptions(ex({ related_grammar: ["g"] }), null))).toEqual(["grammar"]));
});

describe("hintCount", () => {
    it("types taken; an assisted answer counts one; the grade cap stays at the last step", () => {
        expect(hintCount(["shape", "example", "wordType"], false)).toBe(3);
        expect(hintCount([], true)).toBe(1);
        expect(hintCount(["shape"], true)).toBe(1);
        expect(HINT_CAPS[Math.min(hintCount(["a", "b", "c", "d"] as never, false), HINT_CAPS.length - 1)]).toBe(0.5);
    });
});

import { hintApiName, hintsToPost } from "./cardHints";

describe("the names the server knows", () => {
    it("each hint type has one API name; the exercise ones are the element kinds they lower", () => {
        expect(["shape", "phonetic", "example", "wordType", "strokes", "shapeMeaning", "grammar", "relatedVocabulary", "relatedCharacters"].map((t) => hintApiName(t as never)))
            .toEqual(["shape", "phonetic", "example", "word_type", "strokes", "shape_meaning", "grammar", "vocabulary", "calligraphy"]);
    });
    it("the list posted is the types in the order taken; a flip is empty; assisted with no type is any", () => {
        expect(hintsToPost(["example", "shape"])).toEqual(["example", "shape"]);
        expect(hintsToPost([])).toEqual([]);
        expect(hintsToPost([], true)).toEqual(["any"]);
        expect(hintsToPost(["shape"], true)).toEqual(["shape"]);
    });
});

