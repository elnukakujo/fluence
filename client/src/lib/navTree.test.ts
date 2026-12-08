import { describe, expect, it } from "vitest";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { crumbsOf, parentOf, tabOf } from "./navTree";

const L = "/languages/l1";
const LE = `${L}/lesson/e1`;

// [path, desktop parent, phone parent]
const TABLE: [string, string | null, string | null][] = [
	["/", null, null],
	["/study", "/", "/"],
	["/library", "/", "/"],
	["/more", "/", "/"],
	["/inbox", "/", "/more"],
	["/user/u1/update", "/", "/more"],
	["/library/sources", "/library", "/library"],
	["/library/tags", "/library", "/library"],
	["/library/sources/new", "/library/sources", "/library/sources"],
	["/library/tags/merge", "/library/tags", "/library/tags"],
	["/library/sources/s1", "/library/sources", "/library/sources"],
	["/library/tags/t1/update", "/library/tags/t1", "/library/tags/t1"],
	["/languages/new", "/", "/"],
	[L, "/", "/"],
	[`${L}/update`, L, L],
	[`${L}/import`, L, L],
	[`${L}/merge`, L, L],
	[`${L}/lesson/new`, L, L],
	[`${L}/review`, L, L],
	[`${L}/review/queue`, L, L],
	[`${L}/review/by-type`, L, L],
	[`${L}/review/custom`, L, L],
	[`${L}/word/w1`, L, L],
	[`${L}/character/c1`, L, L],
	[`${L}/passage/p1`, L, L],
	[LE, L, L],
	[`${LE}/update`, LE, LE],
	[`${LE}/import`, LE, LE],
	[`${LE}/voc/new`, LE, LE],
	[`${LE}/voc/flashcard`, LE, LE],
	[`${LE}/ex`, LE, LE],
	[`${LE}/ex/practice`, LE, LE],
	[`${LE}/gram/g1`, LE, LE],
	[`${LE}/call/c1/update`, `${LE}/call/c1`, `${LE}/call/c1`],
];

describe("parentOf", () => {
	it.each(TABLE)("%s", (path, desktop, phone) => {
		expect(parentOf(path)).toBe(desktop);
		expect(parentOf(path, { phone: true })).toBe(phone);
	});

	it("an unknown path goes to the nearest valid parent", () => {
		expect(parentOf(`${L}/nope/deeper`)).toBe(L);
		expect(parentOf("/zzz")).toBe("/");
	});

	it("ignores a trailing slash", () => expect(parentOf(`${L}/`)).toBe("/"));
});

describe("crumbsOf", () => {
	it("is the chain from Home to the page, skipping /more on desktop", () => {
		expect(crumbsOf(`${LE}/voc/v1/update`)).toEqual(["/", L, LE, `${LE}/voc/v1`, `${LE}/voc/v1/update`]);
		expect(crumbsOf("/inbox")).toEqual(["/", "/inbox"]);
		expect(crumbsOf("/")).toEqual(["/"]);
	});
});

describe("tabOf", () => {
	it.each([
		["/", "home"], [L, "home"], [`${L}/review/queue`, "home"], ["/study", "study"],
		["/library", "library"], ["/library/tags/t1", "library"],
		["/more", "more"], ["/inbox", "more"], ["/user/u1/update", "more"],
	])("%s", (p, tab) => expect(tabOf(p)).toBe(tab));
});

// Every page.tsx in the app must be a known route: otherwise Back would silently guess.
function pages(dir: string): string[] {
	return readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? pages(p) : f === "page.tsx" ? [dir] : [];
	});
}
describe("every app route is in the table", () => {
	const routes = pages(join(__dirname, "../app")).map((d) =>
		d.replace(join(__dirname, "../app"), "").replace(/\[[^\]]+\]/g, "x1") || "/",
	);
	it.each(routes)("%s", (r) => {
		if (r === "/user/new") return; // logged-out sign-up, no nav
		// a known route has a rule: its parent is not just the generic fallback of a stripped segment
		expect(parentOf(r) === null || parentOf(r, { strict: true }) !== undefined).toBe(true);
	});
});
