/** The one plain sentence list the bar's details give for an answer (RC-27): built only from facts the client has, in the existing wording of the scoring page (SC-2, SC-14, SC-31).
 *  Never a number from the constants (`K`, the day cap, the weights): only counts the learner produced (x of n, how many hints) and a grade name. */
export type WhyFacts = {
    correct?: number; total?: number;
    notTyped?: boolean;                                            // a multiple-choice / matching answer counts less (SC-2)
    hintKinds?: ("vocabulary" | "grammar" | "calligraphy")[];      // exercise: kinds whose gain a hint really lowered
    cardHints?: { count: number; grade: string };                  // card: the number of hints and the best grade left
};
export type WhyLine = { key: "whyCorrect" | "whyEvidence" | "whyHintKinds" | "whyHintCard" | "whyRule"; values?: Record<string, string | number> };

export function scoreWhy(f: WhyFacts): WhyLine[] {
    const lines: WhyLine[] = [];
    if (f.total) lines.push({ key: "whyCorrect", values: { correct: f.correct ?? 0, total: f.total } });
    if (f.notTyped) lines.push({ key: "whyEvidence" });
    if (f.hintKinds?.length) lines.push({ key: "whyHintKinds" });                 // the kinds are named by the component (translated)
    if (f.cardHints && f.cardHints.count > 0) lines.push({ key: "whyHintCard", values: { count: f.cardHints.count, grade: f.cardHints.grade } });
    lines.push({ key: "whyRule" });
    return lines;
}
