"use client";

import { useTranslations } from "next-intl";
import HintMenu, { type HintScope } from "./hintMenu";
import HintTray from "./hintTray";
import type { HintOption, HintType } from "@/utils/cardHints";

/** The Hint row above a flashcard (RC-25): the hint menu button, `children` (Practice) beside it and `trailing` (Delete) at the far end of the same row. Never moves while hints are taken:
 *  what they say is the tray inside the card (`CardHintTray`). The button is left out when the card has nothing new to give. */
export default function HintRow({ options, taken, count, onPick, lastTaken, children, trailing, scope }: {
    scope?: HintScope; options: { type: HintType }[]; taken: HintType[]; count: number; onPick: (type: HintType) => void; lastTaken?: HintType; children?: React.ReactNode; trailing?: React.ReactNode;
}) {
    const t = useTranslations("elements");
    return (
        <div role="group" aria-label={t("hintButton")} className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <HintMenu options={options} taken={taken} count={count} onPick={onPick} lastTaken={lastTaken} scope={scope} />
            {children}
            {trailing && <div className="ml-auto">{trailing}</div>}
        </div>
    );
}

/** The tray of a vocabulary or calligraphy card: the hints taken, in the order taken, with their revealed values. */
export function CardHintTray({ taken, options, newest }: { taken: HintType[]; options: HintOption[]; newest?: HintType }) {
    const t = useTranslations("elements");
    const rows = taken.map((type) => options.find((o) => o.type === type)).filter((o): o is HintOption => !!o).map((o) => ({
        type: o.type,
        value: o.length ? t("hintLength", { n: o.length })
            : o.type === "strokes" ? [o.strokes ? t("strokeCount", { n: o.strokes }) : "", o.radical].filter(Boolean).join(" · ")
            : o.value,
    }));
    return <HintTray rows={rows} newest={newest} />;
}
