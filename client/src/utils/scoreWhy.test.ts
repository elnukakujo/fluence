import { describe, expect, it } from "vitest";
import { scoreWhy } from "./scoreWhy";

const keys = (f: Parameters<typeof scoreWhy>[0]) => scoreWhy(f).map((l) => l.key);

describe("scoreWhy", () => {
    it("always ends with the rule, and has nothing else for a plain answer", () => expect(keys({})).toEqual(["whyRule"]));
    it("says x of n only when the exercise had a total", () => {
        expect(scoreWhy({ correct: 3, total: 4 })[0]).toEqual({ key: "whyCorrect", values: { correct: 3, total: 4 } });
        expect(keys({ total: 0 })).toEqual(["whyRule"]);
    });
    it("every combination of facts stays in order: result, evidence, hint, rule", () => {
        expect(keys({ total: 2, correct: 1, notTyped: true, hintKinds: ["vocabulary"] })).toEqual(["whyCorrect", "whyEvidence", "whyHintKinds", "whyRule"]);
        expect(keys({ notTyped: true, cardHints: { count: 2, grade: "Hard" } })).toEqual(["whyEvidence", "whyHintCard", "whyRule"]);
    });
    it("no hint sentence for no hint, and no number but counts and a grade ever", () => {
        expect(keys({ hintKinds: [], cardHints: { count: 0, grade: "Easy" } })).toEqual(["whyRule"]);
        const values = scoreWhy({ correct: 3, total: 4, cardHints: { count: 2, grade: "Hard" } }).flatMap((l) => Object.entries(l.values ?? {}));
        expect(values).toEqual([["correct", 3], ["total", 4], ["count", 2], ["grade", "Hard"]]);
    });
});
