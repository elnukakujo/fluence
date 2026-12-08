// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }), useSearchParams: () => new URLSearchParams(search), usePathname: () => "/study" }));
vi.mock("next-intl", async () => ({ useTranslations: (await import("@/test/intlMock")).translator }));
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
let pending = [{ language: { id: "b", name: "German" }, entry: { scope_key: "tag:t", session_id: "s", done: 2, total: 9, name: "HSK" } }];
vi.mock("./usePendingReviews", () => ({
	usePendingReviews: () => ({ ready: true, languages: [{ id: "a", name: "Japanese" }, { id: "b", name: "German" }], pending }),
}));
// ReviewEntry is tested on its own (RC-29): here it is a marker that shows what the page asks of it.
vi.mock("@/components/review/reviewEntry", () => ({
	default: ({ languageId, href, hideWhenPending, children }: { languageId: string; href: string; hideWhenPending?: boolean; children?: React.ReactNode }) =>
		<a data-testid="entry" data-hide={String(!!hideWhenPending)} href={href}>{languageId}:{children ?? "resume"}</a>,
}));
import StudyView from "./studyView";

beforeEach(() => { replace.mockClear(); search = ""; });

describe("StudyView", () => {
	it("one tab per language, the one with a pending review first selected, marked with a dot label", () => {
		render(<StudyView userId="u1" />);
		const tabs = screen.getAllByRole("tab");
		expect(tabs.map((t) => t.textContent)).toEqual(["Japanese", "German, pending review"]);
		expect(screen.getByRole("tab", { name: /German/ })).toHaveAttribute("aria-selected", "true");
	});

	it("lists the pending reviews as plain rows with Resume, without any filter or search", () => {
		render(<StudyView userId="u1" />);
		const list = screen.getByRole("region", { name: "Pending reviews" });
		expect(list).toHaveTextContent("German");
		expect(screen.queryByRole("searchbox")).toBeNull();
		expect(screen.queryByRole("textbox")).toBeNull();
	});

	it("?language= picks the tab; arrows move it and replace the URL (no history entry)", () => {
		search = "language=a";
		render(<StudyView userId="u1" />);
		expect(screen.getByRole("tab", { name: "Japanese" })).toHaveAttribute("aria-selected", "true");
		fireEvent.keyDown(screen.getByRole("tab", { name: "Japanese" }), { key: "ArrowRight" });
		expect(replace).toHaveBeenCalledWith("/study?language=b");
	});

	it("start buttons are closed while the language has a pending review (they hide themselves)", () => {
		render(<StudyView userId="u1" />);
		const panel = screen.getByRole("tabpanel");
		const entries = Array.from(panel.querySelectorAll('[data-testid="entry"]'));
		expect(entries.length).toBe(2);
		expect(entries.every((e) => e.getAttribute("data-hide") === "true")).toBe(true);
	});

	it("says there is nothing pending", () => {
		pending = [];
		render(<StudyView userId="u1" />);
		expect(screen.getByText("No pending review.")).toBeInTheDocument();
		pending = [{ language: { id: "b", name: "German" }, entry: { scope_key: "tag:t", session_id: "s", done: 2, total: 9, name: "HSK" } }];
	});
});
