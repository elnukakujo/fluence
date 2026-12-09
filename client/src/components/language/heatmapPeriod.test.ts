import { describe, expect, it } from "vitest";
import { bounds, chunkWeeks, keyOf, parseKey, weeksOf, windowOf, yearsOf } from "./heatmapPeriod";

const TODAY = parseKey("2026-12-09");
const FIRST = parseKey("2025-03-14");
const k = (d: Date) => keyOf(d);

describe("windowOf", () => {
    it("a rolling window ends today and starts n months back (plus a day)", () => {
        const w = windowOf("6m", 0, FIRST, TODAY);
        expect([k(w.start), k(w.end)]).toEqual(["2026-06-10", "2026-12-09"]);
    });
    it("moves back by its own length", () => {
        const w = windowOf("3m", 1, FIRST, TODAY);
        expect([k(w.start), k(w.end)]).toEqual(["2026-06-10", "2026-09-09"]);
    });
    it("the current year ends today, a past year is whole, a leap year has 29 February", () => {
        expect([k(windowOf("2026", 0, FIRST, TODAY).start), k(windowOf("2026", 0, FIRST, TODAY).end)]).toEqual(["2026-01-01", "2026-12-09"]);
        expect(k(windowOf("2026", 1, FIRST, TODAY).end)).toBe("2025-12-31");
        const leap = windowOf("2026", 2, parseKey("2020-01-01"), TODAY);   // 2024
        expect(weeksOf(leap.start, leap.end).length).toBeGreaterThan(52);
        expect(k(leap.end)).toBe("2024-12-31");
    });
    it("never starts before the first practice day, but always shows at least 12 weeks", () => {
        const short = parseKey("2026-11-05");
        const w = windowOf("6m", 0, short, TODAY);
        expect((TODAY.getTime() - w.start.getTime()) / 864e5).toBe(83);
        const long = windowOf("12m", 0, parseKey("2026-10-01"), TODAY);
        expect(k(long.start)).toBe("2026-09-17");
    });
});

describe("bounds", () => {
    it("forward ends at today, back ends at the first practice day", () => {
        expect(bounds(FIRST, "6m", 0, TODAY)).toMatchObject({ canNext: false, canPrev: true });
        expect(bounds(FIRST, "6m", 1, TODAY).canNext).toBe(true);
        expect(bounds(FIRST, "6m", 3, TODAY).canPrev).toBe(false);          // the window starts at the first practice day
        expect(bounds(FIRST, "2025", 0, TODAY).canPrev).toBe(false);        // the year of the first practice
        expect(bounds(FIRST, "2026", 0, TODAY).canPrev).toBe(true);
    });
});

describe("yearsOf", () => {
    it("lists the years from this one back to the first practice", () => {
        expect(yearsOf(FIRST, TODAY)).toEqual(["2026", "2025"]);
    });
});

describe("weeksOf", () => {
    it("starts each week on the Sunday on or before the first day", () => {
        const w = weeksOf(parseKey("2026-12-09"), parseKey("2026-12-20"));
        expect(w.map(k)).toEqual(["2026-12-06", "2026-12-13", "2026-12-20"]);
    });
});

describe("chunkWeeks", () => {
    const weeks = (n: number) => Array.from({ length: n }, (_, i) => i);
    it("keeps cells at 7px or more: 12 months at 358px wraps into two equal rows", () => {
        const { rows, per } = chunkWeeks(weeks(53), 358);
        expect(rows).toHaveLength(2);
        expect(per).toBe(27);
        expect((358 - 28 + 2) / per - 2).toBeGreaterThanOrEqual(7);
    });
    it("6 months is one row, 3 months is one row", () => {
        expect(chunkWeeks(weeks(27), 358).rows).toHaveLength(1);
        expect(chunkWeeks(weeks(14), 358).rows).toHaveLength(1);
    });
    it("every row fits the container and the rows hold the same weeks in order", () => {
        for (const [n, w] of [[53, 280], [105, 358], [27, 1000], [27, 160]] as const) {
            const { rows, per, gap, labelWidth } = chunkWeeks(weeks(n), w);
            expect(rows.flat()).toEqual(weeks(n));
            const cell = (w - labelWidth - gap * (per - 1)) / per;
            expect(cell).toBeGreaterThanOrEqual(w < 200 ? 0 : 7 - 1e-9);
        }
    });
});
