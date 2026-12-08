// The one place that knows the page tree. Back goes to the parent (never to history),
// breadcrumbs are the chain of parents, the tab bar highlights `tabOf`. Spec: nav-redesign-design.
export type Tab = "home" | "study" | "library" | "more";

const L = "/languages/[^/]+";
const LE = `${L}/lesson/[^/]+`;
const LIB = "/library/(?:sources|tags)";

// [pattern, parent] — `$1`-style groups are the captured prefix, "$&" is not used: the parent is a function of the match.
const RULES: [RegExp, (m: RegExpMatchArray) => string][] = [
	[/^\/(?:study|library|more|languages\/new)$/, () => "/"],
	[new RegExp(`^(${L})$`), () => "/"],
	[new RegExp(`^(${LIB})$`), () => "/library"],
	[new RegExp(`^(${LIB})/(?:new|merge)$`), (m) => m[1]],
	[new RegExp(`^(${LIB})/[^/]+$`), (m) => m[1]],
	[new RegExp(`^(${LIB}/[^/]+)/update$`), (m) => m[1]],
	[new RegExp(`^(${L})/(?:update|import|merge|review|lesson/new|lesson/[^/]+|(?:word|character|passage)/[^/]+)$`), (m) => m[1]],
	[new RegExp(`^(${L})/review/(?:by-type|custom|queue)$`), (m) => m[1]],
	[new RegExp(`^(${LE})/(?:update|import|ex)$`), (m) => m[1]],
	[new RegExp(`^(${LE})/(?:voc|gram|call|ex)/[^/]+$`), (m) => m[1]],
	[new RegExp(`^(${LE}/(?:voc|gram|call|ex)/[^/]+)/update$`), (m) => m[1]],
	[new RegExp(`^(${LE})/ex/practice$`), (m) => m[1]],
];
// Phone-only /more sits between Home and these pages; on desktop they hang off Home.
const UNDER_MORE = /^\/(?:inbox|user\/[^/]+\/update)$/;

const clean = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);

/** Parent of `path`, null at Home. Unknown paths walk up to the nearest known one; `strict` returns undefined instead. */
export function parentOf(path: string, opts: { phone?: boolean; strict?: boolean } = {}): string | null | undefined {
	const p = clean(path);
	if (p === "/") return null;
	if (UNDER_MORE.test(p)) return opts.phone ? "/more" : "/";
	for (const [re, parent] of RULES) {
		const m = p.match(re);
		if (m) return parent(m);
	}
	if (opts.strict) return undefined;
	const up = p.replace(/\/[^/]*$/, "") || "/";
	return up === "/" || parentOf(up, { ...opts, strict: true }) !== undefined ? up : parentOf(up, opts);
}

/** Pages from Home to `path` (desktop chain, skips the phone-only /more). */
export function crumbsOf(path: string): string[] {
	const out: string[] = [];
	for (let p: string | null | undefined = clean(path); p; p = parentOf(p) as string | null) out.unshift(p);
	return out;
}

export function tabOf(path: string): Tab {
	if (path === "/study") return "study";
	if (path === "/library" || path.startsWith("/library/")) return "library";
	if (path === "/more" || UNDER_MORE.test(path)) return "more";
	return "home";
}

/** Below `md` (the width where the bottom bar shows): /more is a real step, so Back from the inbox lands there. */
export const isPhone = () => typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 767px)").matches;

/** Back target for the page the browser is on. */
export const backTarget = (path: string) => parentOf(path, { phone: isPhone() }) ?? "/";

/** A review or practice run: the tab bar steps aside (focus mode). */
export const inSession = (p: string) => /\/review\/(?:queue|by-type)$|\/(?:flashcard|ex\/practice)$/.test(p);
