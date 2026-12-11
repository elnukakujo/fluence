import { apiFetch } from "../apiFetch";
import type { Evidence, Skill } from "@/utils/skills";

// ============= Evaluation API =============
export async function evaluateText(exerciseId: string, userText: string) {
  return apiFetch("/api/evaluate/text", { method: "POST", body: { exercise_id: exerciseId, user_text: userText }, errorMessage: "Failed to evaluate text" });
}

/** Character closeness (0..1) of a typed answer to the expected text, and the indices of `expected` that differ. */
export async function scoreTypedAnswer(text: string, expected: string, languageId?: string): Promise<{ closeness: number; diff: number[] }> {
  return apiFetch("/api/evaluate/typed-answer", { method: "POST", body: { text, expected, language_id: languageId }, errorMessage: "Failed to score typed answer" });
}

export async function evaluateSpeech(exerciseId: string, user_audio_url: string, correct_audio_index: number = 0) {
  return apiFetch("/api/evaluate/speech", { method: "POST", body: { exercise_id: exerciseId, user_audio_url: user_audio_url, correct_audio_index: correct_audio_index }, errorMessage: "Failed to evaluate speech" });
}

// ============= Scoring API =============
export type Answer = {
  similarity: number;          // 0..1, the server rejects anything else
  skill: Skill;
  evidence: Evidence;
  durationMs: number;
  hintUsed?: boolean;
  hints?: string[];            // the hint types taken (API names); the server applies the cap, `[]` = none (a plain flip is not a hint)
  side?: "front" | "back";     // vocabulary
};

export async function updateScoreById(elementId: string, a: Answer) {
  const body = {
    similarity: a.similarity, skill: a.skill, evidence_type: a.evidence, duration_ms: a.durationMs, hint_used: a.hintUsed ?? false,
    ...(a.hints ? { hints: a.hints } : {}),
    ...(a.side ? { side: a.side } : {}),
  };
  const [endpoint, idKey]: [string, string] | [] =
    elementId.startsWith("voc_") ? ["/api/vocabulary/score", "vocabulary_id"] :
    elementId.startsWith("gram_") ? ["/api/grammar/score", "grammar_id"] :
    elementId.startsWith("call_") ? ["/api/calligraphy/score", "calligraphy_id"] :
    [];
  if (!endpoint || !idKey) throw new Error(`Unsupported element ID for scoring: ${elementId}`);

  return apiFetch(endpoint, { method: "POST", body: { [idKey]: elementId, ...body }, errorMessage: "Failed to update score" });
}

export type ExerciseResult = { element_id: string; quality: number; skill: Skill; evidence_type: Evidence };

/** How an evaluated answer used one linked element (`/api/evaluate/*` `elements`, spec §9); an element it names not at all counts as used and follows the outcome. */
export type ElementVerdict = { element_id: string; kind: string; verdict: "used_well" | "used_wrong" | "not_used"; by: "rule" | "ai"; note: string; quote: string | null };

/** Credit one exercise attempt: the server counts only a `final` one. `passed` is the outcome decided by the runner or the evaluator (SC-38), `notUsed` the linked ids found
 *  not used, `skill` / `evidenceType` what an element no result names is credited with. Answers `{correct, total, scored, summary}`. */
export async function scoreExercise(exerciseId: string, a: { results: ExerciseResult[]; passed: boolean; notUsed?: string[]; skill: Skill; evidenceType: Evidence; attempt: number; final: boolean; durationMs: number; hintUsed: boolean; hints?: string[] }): Promise<{ correct?: number; total?: number; scored?: boolean; summary?: ScoreSummary | null }> {
  return apiFetch("/api/exercise/score", {
    method: "POST", errorMessage: "Failed to update score",
    body: { exercise_id: exerciseId, results: a.results, passed: a.passed, not_used: a.notUsed ?? [], skill: a.skill, evidence_type: a.evidenceType, attempt: a.attempt, final: a.final, duration_ms: a.durationMs, hint_used: a.hintUsed, ...(a.hints ? { hints: a.hints } : {}) },
  });
}

/** What an answer did to the elements the exercise credited: the mean score before and after, its level, and whether one crossed up. */
export type ScoreSummary = { before: number; after: number; level: string; level_up: boolean; parts?: ScorePart[] };
/** One credited element of an exercise answer: how it moved, and whether a hint lowered its gain (only then the note shows, RC-27). */
export type ScorePart = { element_id: string; kind: "vocabulary" | "grammar" | "calligraphy"; label: string; before: number; after: number; level_before: string; level_after: string; capped: boolean; hint_capped: boolean;
    verdict?: "used_well" | "used_wrong" | "not_used"; small_step?: boolean; combined?: { before: number; after: number } };

/** "I was right": credit a wrong final attempt at full quality, once per `attemptId` (the server answers `{credited}`). */
export async function overrideExercise(exerciseId: string, a: { attemptId: string; results: ExerciseResult[]; passed: boolean; notUsed?: string[]; skill: Skill; evidenceType: Evidence; attempt: number; durationMs: number; hintUsed: boolean; hints?: string[] }): Promise<{ credited?: boolean; summary?: ScoreSummary | null }> {
  return apiFetch(`/api/exercise/${exerciseId}/override`, {
    method: "POST", errorMessage: "Failed to override",
    body: { attempt_id: a.attemptId, results: a.results, passed: a.passed, not_used: a.notUsed ?? [], skill: a.skill, evidence_type: a.evidenceType, attempt: a.attempt, duration_ms: a.durationMs, hint_used: a.hintUsed, ...(a.hints ? { hints: a.hints } : {}) },
  });
}

// ============= Media API =============
async function upload(kind: "image" | "audio", file: File, temporary: boolean) {
  const formData = new FormData();
  formData.append("file", file);
  if (temporary) {
    formData.append("temporary", "true");
  }
  try {
    return await apiFetch(`/media/upload/${kind}`, { method: "POST", body: formData, errorMessage: `Failed to upload ${kind}` });
  } catch (error) {
    console.error("Upload error:", error);
    throw error;
  }
}

export const uploadImage = (file: File, temporary = false) => upload("image", file, temporary);
export const uploadAudio = (file: File, temporary = false) => upload("audio", file, temporary);
