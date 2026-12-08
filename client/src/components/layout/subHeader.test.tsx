// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => ({ useTranslations: (await import("@/test/intlMock")).translator }));
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock("@/api/language", () => ({ getLanguageById: async () => ({ name: "Japanese" }) }));
vi.mock("@/api/lesson", () => ({ getLessonById: async () => ({ title: "L" }) }));
vi.mock("@/api/source", () => ({ getSourceById: async () => ({ name: "S" }) }));
vi.mock("@/api/tag", () => ({ getTagById: async () => ({ name: "T" }) }));
import SubHeader from "./subHeader";

describe("SubHeader", () => {
	it("is desktop-only, so its Back never depends on the viewport (no hydration mismatch): the inbox goes Home", () => {
		window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia; // a phone-sized window
		render(<SubHeader path="/inbox" pendingCount={0} />);
		expect(screen.getByRole("link", { name: "Back to Home" })).toHaveAttribute("href", "/");
	});

	it("links the pending reviews to Study", () => {
		render(<SubHeader path="/study" pendingCount={2} />);
		expect(screen.getByRole("link", { name: /Pending reviews/ })).toHaveAttribute("href", "/study");
	});
});
