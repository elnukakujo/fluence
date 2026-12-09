// Pure helpers of the practice heatmap: which days a period shows, how far it can move, how the weeks wrap so cells stay readable.

export const ROLLING = ["3m", "6m", "12m"] as const;
export type Period = (typeof ROLLING)[number] | (string & {});   // or a calendar year, "2026"
export const isYear = (p: string) => /^\d{4}$/.test(p);

export const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseKey = (key: string) => { const [y, m, d] = key.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, d.getDate());

export type Window = { start: Date; end: Date; year?: number };

/** The days a period shows, `offset` periods back from today. A window never starts before the first practice day, and is at least 12 weeks long (a new account is not a stub). */
export function windowOf(period: Period, offset: number, first: Date, today: Date): Window {
    if (isYear(period)) {
        const year = Number(period) - offset;
        return { start: new Date(year, 0, 1), end: year === today.getFullYear() ? today : new Date(year, 11, 31), year };
    }
    const n = Number(period.replace("m", ""));
    const end = addMonths(today, -n * offset);
    const start = addDays(addMonths(end, -n), 1);
    const floor = first < addDays(end, -83) ? first : addDays(end, -83);
    return { start: start < floor ? floor : start, end };
}

export function bounds(first: Date, period: Period, offset: number, today: Date) {
    const w = windowOf(period, offset, first, today);
    return { start: w.start, end: w.end, canNext: offset > 0, canPrev: w.start > first && !(w.year !== undefined && w.year <= first.getFullYear()) };
}

/** Calendar years from the current one back to the year of the first practice. */
export function yearsOf(first: Date, today: Date): string[] {
    const years: string[] = [];
    for (let y = today.getFullYear(); y >= first.getFullYear(); y--) years.push(String(y));
    return years;
}

/** The Sunday that starts each week of the window. */
export function weeksOf(start: Date, end: Date): Date[] {
    const weeks: Date[] = [];
    for (let d = addDays(start, -start.getDay()); d <= end; d = addDays(d, 7)) weeks.push(d);
    return weeks;
}

/** Splits the weeks into stacked rows of equal width so a cell never falls below 7 px (12 months at 358 px: two rows). */
export function chunkWeeks<T>(weeks: T[], containerWidth: number): { rows: T[][]; per: number; gap: number; labelWidth: number } {
    const labelWidth = 28, min = 7, gap = weeks.length > 40 ? 2 : 3;
    const maxCols = Math.max(8, Math.floor((containerWidth - labelWidth + gap) / (min + gap)));
    const count = Math.ceil(weeks.length / maxCols), per = Math.ceil(weeks.length / count);
    const rows: T[][] = [];
    for (let i = 0; i < weeks.length; i += per) rows.push(weeks.slice(i, i + per));
    return { rows, per, gap, labelWidth };
}

