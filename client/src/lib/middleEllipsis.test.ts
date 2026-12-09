import { expect, it } from "vitest";
import { middleEllipsis } from "./middleEllipsis";

it("keeps short text, shortens long text in the middle to the limit, counts glyphs not code units", () => {
	expect(middleEllipsis("Japanese")).toBe("Japanese");
	const out = middleEllipsis("A very long lesson title about greetings", 20);
	expect([...out]).toHaveLength(20);
	expect(out).toMatch(/^A very lon….*ings$/);
	expect(middleEllipsis("𠮷".repeat(10), 5)).toBe("𠮷𠮷…𠮷𠮷");
});
