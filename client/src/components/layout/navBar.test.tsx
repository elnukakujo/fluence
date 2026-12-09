// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

let path = "/languages/l1/lesson/x";
vi.mock("next-intl", async () => ({ useTranslations: (await import("@/test/intlMock")).translator }));
vi.mock("next/navigation", () => ({ usePathname: () => path, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/components/study/usePendingReviews", () => ({ usePendingReviews: () => ({ pending: [{ language: { name: "J" }, entry: {} }], languages: [], ready: true }) }));
vi.mock("@/components/layout/useCrumbTitles", () => ({ useCrumbTitles: () => ({ "/languages/l1": "Japanese" }) }));
vi.mock("@/components/layout/searchBar", () => ({ default: () => null }));
vi.mock("@/components/layout/accountMenu", () => ({ default: () => null }));
vi.mock("@/components/layout/localeSwitcher", () => ({ default: () => null }));
vi.mock("@/components/layout/goalChip", () => ({ default: () => null }));
vi.mock("@/components/layout/tabBar", () => ({ default: () => null }));
vi.mock("@/components/ingestion/importsIndicator", () => ({ default: () => null }));
vi.mock("@/components/layout/inboxBadge", () => ({ default: () => null }));

import NavBar from "./navBar";

Object.defineProperty(window, "matchMedia", { value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
beforeEach(() => { path = "/languages/l1/lesson/x"; });

describe("NavBar", () => {
  it("has no sub-header bar and no pending-reviews link; the Back button is phone-only (desktop uses the breadcrumbs)", () => {
    render(<NavBar currentUserId="u1" />);
    expect(screen.queryByRole("link", { name: /Pending reviews/ })).toBeNull();
    const back = screen.getByRole("link", { name: "Back to Japanese" });
    expect(back).toHaveClass("md:hidden");
    expect(document.querySelectorAll("header")).toHaveLength(1);
  });

  it("marks Study with a pending dot outside a review, and not inside one", () => {
    const { container, unmount } = render(<NavBar currentUserId="u1" />);
    expect(container.querySelector("a[href='/study'] span.bg-badge")).not.toBeNull();
    unmount();
    path = "/languages/l1/review/queue";
    const again = render(<NavBar currentUserId="u1" />);
    expect(again.container.querySelector("a[href='/study'] span.bg-badge")).toBeNull();
  });
});
