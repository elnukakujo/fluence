"use client";

import { useTranslations } from "next-intl";
import { Volume2 } from "lucide-react";
import type { useLineAudio } from "./lineAudio";

// 44 px round target (.iconbtn) with an 8px gap between neighbours; the speaker column never wraps.
export const ICON_BTN = "iconbtn shrink-0";

/** The one play control of a reading / dictation line; nothing when the line has no stored clip. */
export default function LineAudioButton({ audio, line, label }: { audio: ReturnType<typeof useLineAudio>; line: { audioIndex: number | null }; label: string }) {
    const t = useTranslations("exercises");
    if (!audio.hasAudio(line)) return null;
    return (
        <button type="button" className={ICON_BTN} title={t("play")} aria-label={label} onClick={() => audio.play(line)}>
            <Volume2 size={16} aria-hidden />
        </button>
    );
}
