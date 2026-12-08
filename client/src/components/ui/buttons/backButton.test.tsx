// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
import BackButton from "./backButton";

const at = (path: string, phone = false) => {
	window.history.pushState({}, "", path);
	window.matchMedia = ((q: string) => ({ matches: phone && q.includes("max-width"), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
};

describe("BackButton", () => {
	beforeEach(() => push.mockClear());

	it("goes to the page's parent, not to the last page visited", () => {
		sessionStorage.setItem("nav-history", JSON.stringify(["/library/tags", "/languages/l1/lesson/e1/voc/v1"]));
		at("/languages/l1/lesson/e1/voc/v1");
		render(<BackButton ariaLabel="Back" />);
		fireEvent.click(screen.getByRole("button", { name: "Back" }));
		expect(push).toHaveBeenCalledWith("/languages/l1/lesson/e1");
	});

	it("an explicit href wins", () => {
		at("/languages/l1/review/queue");
		render(<BackButton href="/x" ariaLabel="Back" />);
		fireEvent.click(screen.getByRole("button"));
		expect(push).toHaveBeenCalledWith("/x");
	});

	it("on a phone the inbox goes back to More", () => {
		at("/inbox", true);
		render(<BackButton ariaLabel="Back" />);
		fireEvent.click(screen.getByRole("button"));
		expect(push).toHaveBeenCalledWith("/more");
	});
});
