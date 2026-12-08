import { deleteResume, putResume, type ResumeSave } from "@/api/review";

let tail: Promise<unknown> = Promise.resolve();
/** Saving never blocks a grade: the call returns at once, errors are swallowed (the next answer sends the whole state again).
 *  Requests of one browser go out one after the other, so a late save can never land after the delete that ended the session. */
function enqueue(request: () => Promise<unknown>): void {
    tail = tail.then(request).catch(() => undefined);
}

export const syncResume = (languageId: string, body: ResumeSave) => enqueue(() => putResume(languageId, body));
export const dropResume = (languageId: string, scopeKey: string) => enqueue(() => deleteResume(languageId, scopeKey));
