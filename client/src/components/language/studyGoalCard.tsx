"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BookOpen, Brush, Lock, LockOpen, PenLine, Sparkles } from "lucide-react";
import SectionCard from "@/components/ui/sectionCard";
import SaveButton from "@/components/user/saveButton";
import ToggleRow from "@/components/user/toggleRow";
import NumberField from "@/components/ui/input/numberField";
import RebuildMenuDialog from "./rebuildMenuDialog";
import PresetPicker, { type Pace } from "@/components/user/presetPicker";
import presets from "@/shared/presets.json";
import { presetQuantities, type Period } from "@/utils/goalSplit";
import { getSettingsGroup, saveSettingsGroup } from "@/api/settings";
import { getAvailableLanguages } from "@/api/language";
import { getStudyGoal, resetStudyGoal, saveStudyGoal, type GoalKind, type StudyGoal, type StudyGoalState } from "@/api/studyGoal";
import type Language from "@/interface/containers/Language";
import InlineError from "@/components/ui/inlineError";
import ClassicSelectMenu from "@/components/ui/selectMenu/classicSelectMenu";

const PERIODS: StudyGoal["period"][] = ["week", "biweek", "month"];
type Draft = Pick<StudyGoal, "period" | "n_vocabulary" | "n_grammar" | "n_calligraphy" | "r_vocabulary" | "r_grammar" | "r_calligraphy" | "active" | "auto">;
const KINDS: { kind: GoalKind; label: string; n: keyof Draft; r: keyof Draft; Icon: typeof BookOpen }[] = [
    { kind: "vocabulary", label: "section_voc", n: "n_vocabulary", r: "r_vocabulary", Icon: BookOpen },
    { kind: "grammar", label: "section_gram", n: "n_grammar", r: "r_grammar", Icon: PenLine },
    { kind: "calligraphy", label: "section_call", n: "n_calligraphy", r: "r_calligraphy", Icon: Brush },
];
const BLANK: Draft = { period: "week", n_vocabulary: 0, n_grammar: 0, n_calligraphy: 0, r_vocabulary: 0, r_grammar: 0, r_calligraphy: 0, active: true, auto: false };
const draftOf = (s: StudyGoalState): Draft => s.goal ? {
    period: s.goal.period, active: s.goal.active, auto: s.goal.auto,
    n_vocabulary: s.goal.n_vocabulary, n_grammar: s.goal.n_grammar, n_calligraphy: s.goal.n_calligraphy,
    r_vocabulary: s.goal.r_vocabulary, r_grammar: s.goal.r_grammar, r_calligraphy: s.goal.r_calligraphy,
} : BLANK;

/** Study goals, one card per language with two states. Unlocked: edit the period and the new / review quantities
 *  per type, then "Lock goals" saves them and builds the period's menu now. Locked: a read-only summary; the lock
 *  unlocks it for editing (the current menu stays active until it is locked again). */
export default function StudyGoalsCard({ userId }: { userId: string }) {
    const t = useTranslations("study");
    const locale = useLocale();
    const [languages, setLanguages] = useState<Language[]>([]);
    const [languageId, setLanguageId] = useState("");
    const [states, setStates] = useState<Record<string, StudyGoalState>>({});
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [editing, setEditing] = useState<Set<string>>(new Set());   // locked languages the user unlocked
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        getAvailableLanguages(userId).then((l: Language[]) => { setLanguages(l); setLanguageId((cur) => cur || l[0]?.id || ""); }).catch(() => {});
    }, [userId]);

    const [pace, setPace] = useState<Pace | null>(null);          // the account's three pace numbers: a preset fills them, locking the goal saves them
    const [savedPace, setSavedPace] = useState<Pace | null>(null);
    useEffect(() => {
        getSettingsGroup("pace").then((g) => { const v = g.values as unknown as Pace; setPace(v); setSavedPace(v); }).catch(() => {});
    }, []);

    useEffect(() => {
        if (!languageId || states[languageId]) return;
        getStudyGoal(languageId)
            .catch(() => ({ goal: null, progress: null }) as StudyGoalState)
            .then((s) => { setStates((x) => ({ ...x, [languageId]: s })); setDrafts((d) => ({ ...d, [languageId]: draftOf(s) })); });
    }, [languageId, states]);

    const [confirming, setConfirming] = useState(false);
    const setEdit = (id: string, on: boolean) => setEditing((cur) => { const n = new Set(cur); if (on) n.add(id); else n.delete(id); return n; });

    /** Save the numbers as the user's own and (re)build the menu; `rebuild` when a menu of theirs already exists. */
    const lock = async (rebuild: boolean) => {
        setConfirming(false);
        setError("");
        setSaving(true);
        try {
            if (pace && JSON.stringify(pace) !== JSON.stringify(savedPace)) { await saveSettingsGroup("pace", { ...pace }); setSavedPace(pace); }
            let s = await saveStudyGoal(languageId, { ...drafts[languageId], auto: false });
            if (rebuild) s = await resetStudyGoal(languageId);
            setStates((x) => ({ ...x, [languageId]: s }));
            setDrafts((d) => ({ ...d, [languageId]: draftOf(s) }));
            setEdit(languageId, false);
        } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
        finally { setSaving(false); }
    };
    const cancelEdit = () => { setDrafts((d) => ({ ...d, [languageId]: draftOf(states[languageId]) })); setEdit(languageId, false); };

    if (languages.length === 0) return null;
    const draft = drafts[languageId];
    const progress = states[languageId]?.progress;
    const hasOwnMenu = !!progress && !!states[languageId]?.goal && !states[languageId].goal!.auto;   // a menu the user locked before
    const isLocked = hasOwnMenu && !editing.has(languageId);
    const submit = (e: React.FormEvent) => { e.preventDefault(); if (hasOwnMenu) setConfirming(true); else lock(false); };
    // changing a quantity makes the goal the user's own (it stops following your pace numbers)
    const edit = (patch: Partial<Draft>, own = false) => {
        setDrafts((d) => ({ ...d, [languageId]: { ...d[languageId], ...patch, ...(own ? { auto: false } : {}) } }));
    };
    const shown = KINDS.filter((k) => !states[languageId]?.kinds || states[languageId].kinds!.includes(k.kind));       // the types this course studies
    const kindsShown = shown.map((k) => k.kind);
    /** The form still holds exactly this preset: its streak minimum and its numbers for the period (per type). Editing any of them un-selects it. */
    const holds = (p: Pace, period: Period) => {
        if (!draft || !pace || pace.streak_min_answers !== p.streak_min_answers) return false;
        const q = presetQuantities(p.new_per_week, p.reviews_per_day, period, kindsShown);
        return KINDS.every(({ kind, n, r }) => !kindsShown.includes(kind) || (draft[n] === q.n[kind] && draft[r] === q.r[kind]));
    };
    const preset = draft && (Object.values(presets) as Pace[]).find((p) => holds(p, draft.period));
    const suggested = pace && draft ? presetQuantities(pace.new_per_week, pace.reviews_per_day, draft.period, kindsShown) : null;   // the pace in force (a preset's numbers), for this period
    const fillFrom = (p: Pace, period: Period, auto = false) => {
        const q = presetQuantities(p.new_per_week, p.reviews_per_day, period, kindsShown);
        edit({ period, n_vocabulary: q.n.vocabulary ?? 0, n_grammar: q.n.grammar ?? 0, n_calligraphy: q.n.calligraphy ?? 0,
               r_vocabulary: q.r.vocabulary ?? 0, r_grammar: q.r.grammar ?? 0, r_calligraphy: q.r.calligraphy ?? 0, ...(auto ? { auto: true } : {}) }, !auto);
    };
    const useSuggested = () => pace && draft && fillFrom(pace, draft.period, true);
    const pickPeriod = (period: Period) => (preset ? fillFrom(preset, period) : edit({ period }));   // a preset in force follows the period
    const sameAsSuggested = !!suggested && shown.every(({ kind, n, r }) => draft?.[n] === suggested.n[kind] && draft?.[r] === suggested.r[kind]);
    const date = (iso: string) => new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

    return (
        <form onSubmit={submit}>
            <SectionCard title={t("goalTitle")}>
                <p className="text-sm text-muted">{t("goalHint")}</p>
                <ClassicSelectMenu className="w-full max-w-xs" label={t("goalLanguage")} options={languages.map((l) => l.id)}
                    optionLabel={(id) => languages.find((l) => l.id === id)?.name} selectedOption={languageId} onChange={(v) => setLanguageId(v as string)} />

                <RebuildMenuDialog open={confirming} mastered={progress?.rebuild?.mastered ?? 0} redraw={progress?.rebuild?.redraw ?? 0}
                    onConfirm={() => lock(true)} onCancel={() => setConfirming(false)} />

                {isLocked && progress && (
                    <section className="lock-panel" role="note">
                        <div className="lock-head">
                            <button type="button" className="lock-btn" onClick={() => setEdit(languageId, true)} aria-label={t("goalUnlockLabel")} title={t("goalUnlockLabel")}>
                                <Lock size={18} aria-hidden />
                            </button>
                            <div className="flex flex-col">
                                <p className="font-semibold">{t("goalLockedTitle", { end: date(progress.cycle_end) })}</p>
                                <p className="text-sm text-muted">{date(progress.cycle_start)} – {date(progress.cycle_end)} · {t("goalUnlockHint")}</p>
                            </div>
                            {!progress.active && <span className="pill ml-auto">{t("goalPaused")}</span>}
                        </div>
                        <ul className="lock-rows">
                            {KINDS.filter((k) => progress.types[k.kind].n + progress.types[k.kind].r > 0).map(({ kind, label, Icon }) => (
                                <li key={kind} className="lock-row">
                                    <span className="lock-row-name"><Icon size={16} className="text-accent-text" aria-hidden />{t(label)}</span>
                                    <span className="pill"><b>{progress.types[kind].n}</b>{t("goalColNew").toLowerCase()}</span>
                                    <span className="pill"><b>{progress.types[kind].r}</b>{t("goalColReview").toLowerCase()}</span>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {!isLocked && draft && (
                    <section className="lock-panel" aria-label={t("goalEditing")}>
                        <div className="lock-head">
                            <span className="lock-badge" aria-hidden><LockOpen size={18} /></span>
                            <div className="flex flex-col">
                                <p className="font-semibold">{t("goalEditing")}</p>
                                <p className="text-sm text-muted">{hasOwnMenu ? t("goalEditingKeep") : t("goalEditingFirst")}</p>
                            </div>
                        </div>
                        <div className="flex flex-col gap-1">
                            <span className="text-sm opacity-70">{t("period")}</span>
                            <div className="filter-chips" role="group" aria-label={t("period")}>
                                {PERIODS.map((k) => (
                                    <button key={k} type="button" aria-pressed={draft.period === k} className={`filter-chip min-h-11 px-4 text-sm ${draft.period === k ? "active" : ""}`} onClick={() => pickPeriod(k)}>{t(`period_${k}`)}</button>
                                ))}
                            </div>
                        </div>
                        {pace && <PresetPicker isSelected={(p) => holds(p, draft.period)} period={draft.period} onPick={(p) => { setPace(p); fillFrom(p, draft.period); }} />}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" role="status">
                            <span className={`inline-flex items-center gap-1.5 ${draft.auto ? "text-accent-text" : "text-muted"}`}>
                                <Sparkles size={14} aria-hidden />{draft.auto ? t("goalAuto") : t("goalCustom")}
                            </span>
                            {draft.auto && <span className="text-muted">{t("goalAutoHint")}</span>}
                            {suggested && !sameAsSuggested && <button type="button" className="btn btn-secondary min-h-11" onClick={useSuggested}>{t("goalUseSuggested")}</button>}
                        </div>
                        <div className="lock-rows grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-3" role="group" aria-label={t("goalQuantities")}>
                            <span aria-hidden />
                            <span className="text-xs uppercase tracking-wide text-muted">{t("goalColNew")}</span>
                            <span className="text-xs uppercase tracking-wide text-muted">{t("goalColReview")}</span>
                            {shown.map(({ kind, label, n, r, Icon }) => (
                                <div key={kind} className="contents">
                                    <span className="inline-flex items-center gap-2 text-sm"><Icon size={16} aria-hidden className="text-muted" />{t(label)}</span>
                                    <NumberField ariaLabel={`${t(label)}: ${t("goalColNew")}`} value={draft[n] as number} onChange={(v) => edit({ [n]: v === "" ? 0 : v }, true)} />
                                    <NumberField ariaLabel={`${t(label)}: ${t("goalColReview")}`} value={draft[r] as number} onChange={(v) => edit({ [r]: v === "" ? 0 : v }, true)} />
                                </div>
                            ))}
                        </div>
                        {pace && (
                            <label className="flex items-center justify-between gap-3 text-sm">
                                <span className="flex flex-col"><span>{t("streakMinLabel")}</span><span className="text-xs text-muted">{t("streakMinHint")}</span></span>
                                <NumberField min={1} max={1000} ariaLabel={t("streakMinLabel")} value={pace.streak_min_answers} onChange={(v) => setPace({ ...pace, streak_min_answers: v === "" ? 1 : v })} />
                            </label>
                        )}
                        <ToggleRow label={t("goalActive")} description={t("goalActiveDesc")} checked={draft.active} onChange={(v) => edit({ active: v })} />
                        <div className="flex flex-wrap items-center gap-3">
                            <SaveButton isLoading={saving} onSuccessLabel={t("goalLocked")}>{t("goalLock")}</SaveButton>
                            {hasOwnMenu && <button type="button" className="btn btn-secondary min-h-11" onClick={cancelEdit}>{t("goalCancel")}</button>}
                        </div>
                    </section>
                )}

                <details className="callout">
                    <summary>{t("goalHowTitle")}</summary>
                    <p className="mt-1">{t("goalHowBody")}</p>
                </details>
                {error && <InlineError>{error}</InlineError>}
            </SectionCard>
        </form>
    );
}
