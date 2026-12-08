import { describe, expect, it } from "vitest";
import { crumbLabel } from "./crumbLabel";

describe("crumbLabel", () => {
	it.each([
		["/", { key: "home" }],
		["/study", { key: "study" }],
		["/library/sources", { key: "crumbSources" }],
		["/library/tags/new", { key: "crumbNew" }],
		["/inbox", { key: "crumbInbox" }],
		["/user/u1/update", { key: "crumbSettings" }],
		["/languages/l1", { entity: "language", id: "l1" }],
		["/languages/l1/lesson/e1", { entity: "lesson", id: "e1" }],
		["/library/sources/s1", { entity: "source", id: "s1" }],
		["/library/tags/t1", { entity: "tag", id: "t1" }],
		["/languages/l1/word/w1", { key: "crumbWord" }],
		["/languages/l1/lesson/e1/voc/v1", { key: "crumbVoc" }],
		["/languages/l1/lesson/e1/voc/v1/update", { key: "crumbUpdate" }],
		["/languages/l1/lesson/e1/ex/practice", { key: "crumbPractice" }],
		["/languages/l1/lesson/e1/call/flashcard", { key: "crumbFlashcard" }],
		["/languages/l1/review/queue", { key: "crumbReview" }],
		["/languages/new", { key: "crumbNew" }],
	])("%s", (p, want) => expect(crumbLabel(p)).toEqual(want));
});
