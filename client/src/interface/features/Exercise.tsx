import { BaseFeature } from "../base";

export type ExerciseContent =
    | { segments: string[]; blanks: { options?: string[]; answer: string; element_id?: string }[] } // type_in_the_blank / select_in_the_blank; element_id = the linked element the blank tests
    | { pairs: [string, string][]; element_ids?: (string | null)[] } // matching; element_ids[i] = the linked element pair i tests
    | { items: string[]; answer_order: number[] } // organize
    | { statement: string; answer: boolean } // true_false
    | { options: string[]; correct: number[] } // quizz
    | { speakers: { id: string; name: string }[]; lines: { speakerId: string; text: string; translation?: string | null; audioIndex: number | null }[] } // reading
    | { lines: { text: string; audioIndex: number | null }[] }; // dictation

export default interface Exercise extends BaseFeature {
    exercise_type?: 'essay' | 'answering' | 'translate' | 'organize' | 'conversation' |
                    'type_in_the_blank' | 'select_in_the_blank' | 'matching' | 'true_false' | 'speaking' | 'quizz' | 'reading' | 'dictation';
    question: string;
    answer: string;
    accepted_answers?: string[];   // extra answers that count as right besides `answer` (translate / answering)
    text_support?: string;
    content?: ExerciseContent;
    generation_batch_id?: string | null;   // set on AI-generated exercises
    machine_made?: boolean;                // made by AI (stays set after acceptance)
    draft?: boolean;                       // AI-made and not accepted yet: not in study
    review_reason?: string | null;         // set = generated exercise waiting for review
    category?: string | null;   // exam-section slug (see getExamCategories); null = uncategorized
    user_mode?: "boost" | "ban" | null;   // this user's own mode on the exercise
    banned?: boolean;                      // effective ban (own or by type): never practised or reviewed
    boosted?: boolean;                     // effective boost
    no_score?: boolean;                    // linked to no studied element: answering it moves no score (D6, set by the review queue)
    needs?: string[];   // what the user must still provide before practising (e.g. "audio"); empty = ready

    related_vocabulary?: string[];
    related_calligraphy?: string[];
    related_grammar?: string[];
};