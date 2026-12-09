// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let path = "/languages/l1";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
vi.mock("./useCrumbTitles", () => ({ useCrumbTitles: (ps: string[]) => Object.fromEntries(ps.map((p) => [p, p === "/" ? "Home" : "An extraordinarily long language name here"])) }));
vi.mock("next-intl", async () => ({ useTranslations: (await import("@/test/intlMock")).translator }));
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import PageTrail from "./pageTrail";

describe("PageTrail", () => {
  it("is a plain trail in the page flow: no bar, desktop only, crumbs linked, long names cut with the full name in title", () => {
    const { container } = render(<PageTrail />);
    expect(container.firstElementChild).toHaveClass("hidden", "md:block");
    expect(container.firstElementChild?.className).not.toMatch(/\b(border|bg-)/);
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    const current = screen.getByText(/…/);
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current).toHaveAttribute("title", "An extraordinarily long language name here");
  });

  it("is absent on Home", () => {
    path = "/";
    expect(render(<PageTrail />).container).toBeEmptyDOMElement();
  });
});
