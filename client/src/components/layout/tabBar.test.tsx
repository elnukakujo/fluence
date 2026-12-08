// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let path = "/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
vi.mock("next-intl", async () => ({ useTranslations: (await import("@/test/intlMock")).translator }));
import TabBar from "./tabBar";

describe("TabBar", () => {
	it("has exactly Home, Study, Library, More — no words, characters or passages", () => {
		render(<TabBar pendingCount={0} />);
		expect(screen.getAllByRole("link").map((a) => a.textContent)).toEqual(["Home", "Study", "Library", "More"]);
	});

	it.each([["/", "Home"], ["/languages/l1/lesson/e1", "Home"], ["/study", "Study"], ["/library/tags/t1", "Library"], ["/inbox", "More"]])("%s highlights %s", (p, tab) => {
		path = p;
		render(<TabBar pendingCount={0} />);
		const on = screen.getAllByRole("link").filter((a) => a.hasAttribute("aria-current"));
		expect(on.map((a) => a.textContent)).toEqual([tab]);
	});

	it("says the pending count in the Study link's name, not as a bare number", () => {
		path = "/";
		render(<TabBar pendingCount={2} />);
		expect(screen.getByRole("link", { name: "Study, 2 pending reviews" })).toBeInTheDocument();
	});

	it("steps aside in a review run", () => {
		path = "/languages/l1/review/queue";
		const { container } = render(<TabBar pendingCount={0} />);
		expect(container).toBeEmptyDOMElement();
	});
});
