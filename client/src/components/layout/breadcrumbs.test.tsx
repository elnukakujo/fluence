// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => ({ useTranslations: (await import("@/test/intlMock")).translator }));
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock("@/api/language", () => ({ getLanguageById: async () => ({ name: "Japanese" }) }));
vi.mock("@/api/lesson", () => ({ getLessonById: async () => ({ title: "Greetings" }) }));
vi.mock("@/api/source", () => ({ getSourceById: async () => ({ name: "S" }) }));
vi.mock("@/api/tag", () => ({ getTagById: async () => ({ name: "T" }) }));
import Breadcrumbs from "./breadcrumbs";

describe("Breadcrumbs", () => {
	it("Home › language › lesson › kind, each parent a link, the page itself current", async () => {
		render(<Breadcrumbs path="/languages/l1/lesson/e1/voc/v1" />);
		await waitFor(() => expect(screen.getByRole("link", { name: "Japanese" })).toHaveAttribute("href", "/languages/l1"));
		await waitFor(() => expect(screen.getByRole("link", { name: "Greetings" })).toHaveAttribute("href", "/languages/l1/lesson/e1"));
		expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
		expect(screen.getByText("Vocabulary")).toHaveAttribute("aria-current", "page");
	});
});
