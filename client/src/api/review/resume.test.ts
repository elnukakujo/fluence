import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.hoisted(() => vi.fn());
vi.mock("../apiFetch", () => ({ apiFetch: fetchMock }));

import { getQueueOrResume, queueHref, scopeKeyOf } from "./index";

const pile = (ids: string[], spare: string[] = []) => ({ session_id: "s1", done: [], swaps: 0, items: [...ids.map((id) => ({ id })), ...spare.map((id) => ({ id, spare: true }))] });
beforeEach(() => fetchMock.mockReset());

describe("the custom review (free) is a persisted scope", () => {
    it("has the key 'free', and a link without ids asks to resume", () => {
        expect(scopeKeyOf({ scope: "free", ids: ["a"] })).toBe("free");
        expect(queueHref("l1", { scope: "free", ids: [] })).toBe("/languages/l1/review/queue?scope=free&resume=1");
        expect(queueHref("l1", { scope: "free", ids: ["a", "b"] })).toBe("/languages/l1/review/queue?scope=free&ids=a%2Cb");
    });
    it("'resume' (no ids) opens the pending pile, or an empty queue when it was finished elsewhere", async () => {
        fetchMock.mockResolvedValueOnce(pile(["a", "b"]));
        expect((await getQueueOrResume("l1", { scope: "free", ids: [] })).resume?.sessionId).toBe("s1");
        fetchMock.mockResolvedValueOnce(null);
        expect(await getQueueOrResume("l1", { scope: "free", ids: [] })).toEqual({ items: [] });
        expect(fetchMock).toHaveBeenCalledTimes(2);                                       // never the 400 of a queue without ids
    });
    it("a reload with the same ids resumes; other ids start a new review that will replace it", async () => {
        fetchMock.mockResolvedValueOnce(pile(["a", "b"], ["spare"]));
        expect((await getQueueOrResume("l1", { scope: "free", ids: ["a", "b", "c"] })).resume).toBeDefined();
        fetchMock.mockResolvedValueOnce(pile(["a", "b"])).mockResolvedValueOnce([{ id: "x" }]);
        const fresh = await getQueueOrResume("l1", { scope: "free", ids: ["x"] });
        expect(fresh.resume).toBeUndefined();
        expect(fresh.items).toEqual([{ id: "x" }]);
    });
});
