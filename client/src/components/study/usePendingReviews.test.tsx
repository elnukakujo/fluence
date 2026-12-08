// @vitest-environment jsdom
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/api/language", () => ({ getAvailableLanguages: async () => [{ id: "a", name: "Japanese" }, { id: "b", name: "German" }, { id: "c", name: "Thai" }] }));
vi.mock("@/lib/review/pending", () => ({
	pendingOf: async (id: string) => (id === "a" || id === "c" ? { scope_key: "daily", session_id: "s", done: 1, total: 4, name: null } : null),
	onPendingChange: () => () => {},
}));
import { usePendingReviews } from "./usePendingReviews";

describe("usePendingReviews", () => {
	it("lists the languages that have a pending review, in language order, and the others", async () => {
		const { result } = renderHook(() => usePendingReviews("u1"));
		await waitFor(() => expect(result.current.ready).toBe(true));
		expect(result.current.languages.map((l) => l.id)).toEqual(["a", "b", "c"]);
		expect(result.current.pending.map((p) => p.language.id)).toEqual(["a", "c"]);
	});

	it("is empty without a user", async () => {
		const { result } = renderHook(() => usePendingReviews(null));
		expect(result.current.pending).toEqual([]);
	});
});
