import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.hoisted(() => vi.fn());
vi.mock("../apiFetch", () => ({ apiFetch: fetchMock }));
vi.mock("next/navigation", () => ({ redirect: vi.fn((to: string) => { throw new Error(`REDIRECT ${to}`); }) }));

import { getQueueOrResume, queueHref, redirectIfOtherPending, resumeHref, scopeKeyOf, type ScopeParams } from "./index";

const NONE: unknown[] = [];
const other = (key: string) => [{ scope_key: key, session_id: "x", done: 1, total: 4, name: null }];

const pile = (ids: string[], spare: string[] = []) => ({ session_id: "s1", done: [], swaps: 0, items: [...ids.map((id) => ({ id })), ...spare.map((id) => ({ id, spare: true }))] });
beforeEach(() => fetchMock.mockReset());

describe("the custom review (free) is a persisted scope", () => {
    it("has the key 'free', and a link without ids asks to resume", () => {
        expect(scopeKeyOf({ scope: "free", ids: ["a"] })).toBe("free");
        expect(queueHref("l1", { scope: "free", ids: [] })).toBe("/languages/l1/review/queue?scope=free&resume=1");
        expect(queueHref("l1", { scope: "free", ids: ["a", "b"] })).toBe("/languages/l1/review/queue?scope=free&ids=a%2Cb");
    });
    it("'resume' (no ids) opens the pending pile, or an empty queue when it was finished elsewhere", async () => {
        fetchMock.mockResolvedValueOnce(other("free")).mockResolvedValueOnce(pile(["a", "b"]));
        expect((await getQueueOrResume("l1", { scope: "free", ids: [] })).resume?.sessionId).toBe("s1");
        fetchMock.mockResolvedValueOnce(NONE).mockResolvedValueOnce(null);
        expect(await getQueueOrResume("l1", { scope: "free", ids: [] })).toEqual({ items: [] });
        expect(fetchMock).toHaveBeenCalledTimes(4);                                       // never the 400 of a queue without ids
    });
    it("a reload with the same ids resumes; other ids start a new review that will replace it", async () => {
        fetchMock.mockResolvedValueOnce(other("free")).mockResolvedValueOnce(pile(["a", "b"], ["spare"]));
        expect((await getQueueOrResume("l1", { scope: "free", ids: ["a", "b", "c"] })).resume).toBeDefined();
        fetchMock.mockResolvedValueOnce(other("free")).mockResolvedValueOnce(pile(["a", "b"])).mockResolvedValueOnce([{ id: "x" }]);
        const fresh = await getQueueOrResume("l1", { scope: "free", ids: ["x"] });
        expect(fresh.resume).toBeUndefined();
        expect(fresh.items).toEqual([{ id: "x" }]);
    });
});


describe("one pending review per language: a page that would start another goes back to the language page", () => {
    it("the daily, tag, custom (ids) and flashcard pages redirect while another scope is pending", async () => {
        const pages: ScopeParams[] = [{ scope: "daily" }, { scope: "tag", tag_id: "t1" }, { scope: "free", ids: ["a"] }];
        for (const params of pages) {
            fetchMock.mockResolvedValueOnce(other("lesson:les1"));
            await expect(getQueueOrResume("l1", params)).rejects.toThrow("REDIRECT /languages/l1");
        }
        fetchMock.mockResolvedValueOnce(other("daily"));
        await expect(redirectIfOtherPending("l1")).rejects.toThrow("REDIRECT /languages/l1");
        expect(fetchMock).toHaveBeenCalledTimes(4);                                      // never a queue request
    });
    it("the pending scope itself resumes, nothing pending starts, and a failing list never blocks", async () => {
        fetchMock.mockResolvedValueOnce(other("tag:t1")).mockResolvedValueOnce(pile(["a"]));
        expect((await getQueueOrResume("l1", { scope: "tag", tag_id: "t1" })).resume).toBeDefined();
        fetchMock.mockResolvedValueOnce(NONE);
        await expect(redirectIfOtherPending("l1")).resolves.toBeUndefined();
        fetchMock.mockRejectedValueOnce(new Error("down"));
        await expect(redirectIfOtherPending("l1")).resolves.toBeUndefined();
    });
    it("Resume goes to the queue page of the pending scope", () => {
        expect(resumeHref("l1", "daily")).toBe("/languages/l1/review");
        expect(resumeHref("l1", "tag:t1")).toBe("/languages/l1/review/queue?scope=tag&tag_id=t1");
        expect(resumeHref("l1", "type:vocabulary")).toBe("/languages/l1/review/queue?scope=type&type=vocabulary");
        expect(resumeHref("l1", "free")).toBe("/languages/l1/review/queue?scope=free&resume=1");
    });
});
