export type CrumbLabel = { key: string } | { entity: "language" | "lesson" | "source" | "tag"; id: string };

const LAST: Record<string, string> = {
	study: "study", library: "library", more: "more", inbox: "crumbInbox", sources: "crumbSources", tags: "crumbTags", update: "crumbUpdate", import: "crumbImport", merge: "crumbMerge", new: "crumbNew",
	review: "crumbReview", queue: "crumbReview", custom: "crumbReview", "by-type": "crumbReview", flashcard: "crumbFlashcard", practice: "crumbPractice", ex: "crumbEx",
};
const KIND: Record<string, string> = { word: "crumbWord", character: "crumbCharacter", passage: "crumbPassage", voc: "crumbVoc", gram: "crumbGram", call: "crumbCall", ex: "crumbEx" };

/** What the breadcrumb for `path` says: a translation key (navBar), or a named thing whose name the caller looks up. */
export function crumbLabel(path: string): CrumbLabel {
	if (path === "/") return { key: "home" };
	const s = path.split("/").filter(Boolean);
	const last = s[s.length - 1], prev = s[s.length - 2];
	if (s[0] === "user" && last === "update") return { key: "crumbSettings" };
	if (s[0] === "languages" && s.length === 2 && last !== "new") return { entity: "language", id: last };
	if (s[0] === "languages" && s[2] === "lesson" && s.length === 4 && last !== "new") return { entity: "lesson", id: last };
	if (s[0] === "library" && s.length === 3 && !["new", "merge"].includes(last)) return { entity: prev === "sources" ? "source" : "tag", id: last };
	if (KIND[prev] && s.length > 2 && !LAST[last]) return { key: KIND[prev] };
	return { key: LAST[last] ?? "crumbLanguage" };
}
