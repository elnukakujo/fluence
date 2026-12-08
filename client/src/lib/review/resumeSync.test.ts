import { describe, expect, it, vi, beforeEach } from "vitest";

const calls: string[] = [];
const releases: (() => void)[] = [];
let failNextPut = false;
vi.mock("@/api/review", () => ({
    putResume: vi.fn((_l: string, b: { done: string[] }) => {
        calls.push(`put:${b.done.length}`);
        if (failNextPut) { failNextPut = false; return Promise.reject(new Error("offline")); }
        return new Promise<void>((r) => { releases.push(r); });       // hangs until released
    }),
    deleteResume: vi.fn(() => { calls.push("delete"); return Promise.resolve(); }),
}));

const body = (n: number) => ({ scope_key: "daily", session_id: "s", card_ids: ["a"], queue_len: 1, swaps: 0, done: Array(n).fill("a") });
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("resumeSync", () => {
    beforeEach(() => { vi.resetModules(); calls.length = 0; releases.length = 0; failNextPut = false; });

    it("returns at once while the server hangs", async () => {
        const { syncResume } = await import("./resumeSync");
        expect(syncResume("l1", body(1))).toBeUndefined();
    });
    it("sends one request after the other, so a save never lands after the delete", async () => {
        const { syncResume, dropResume } = await import("./resumeSync");
        syncResume("l1", body(1)); dropResume("l1", "daily");
        await tick();
        expect(calls).toEqual(["put:1"]);                 // the delete waits for the hanging save
        releases[0]();
        await tick();
        expect(calls).toEqual(["put:1", "delete"]);
    });
    it("swallows a failing request and keeps going", async () => {
        const { syncResume, dropResume } = await import("./resumeSync");
        failNextPut = true;
        syncResume("l1", body(2)); dropResume("l1", "daily");
        await tick(); await tick();
        expect(calls).toEqual(["put:2", "delete"]);
    });
});
