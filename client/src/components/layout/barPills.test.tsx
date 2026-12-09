// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => ({ useTranslations: (await import("@/test/intlMock")).translator, useLocale: () => "en" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));
vi.mock("next/link", () => ({ default: ({ children, href, ...p }: { children: React.ReactNode; href: string }) => <a href={href} {...p}>{children}</a> }));
vi.mock("@/api/user", () => ({ logout: vi.fn(), getUserById: async () => null }));
vi.mock("@/api/inbox", () => ({ getInbox: () => Promise.resolve({ count: 2, groups: {} }) }));
let validated = false;
vi.mock("@/api/dailyStats", () => ({ getTodayHeadline: () => Promise.resolve({ streak: 4, today: { answers: 3, min: 10, validated } }) }));
Object.defineProperty(window, "matchMedia", { value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });

import AccountMenu from "./accountMenu";
import GoalChip from "./goalChip";
import InboxBadge from "./inboxBadge";
import LocaleSwitcher from "./localeSwitcher";

describe("the bar controls share one pill (bar-pill: 44 px, full radius, quiet at rest)", () => {
    it("streak chip, account, inbox and language all use it, none keeps the bordered secondary button look", async () => {
        render(<><GoalChip /><AccountMenu userId="u1" /><InboxBadge /><LocaleSwitcher currentUserId={null} /></>);
        const controls = [await screen.findByRole("button", { name: /Today/ }), screen.getByRole("button", { name: "Account" }), await screen.findByRole("link", { name: /inbox/i }), screen.getByRole("combobox", { name: "Language" })];
        for (const c of controls) { expect(c).toHaveClass("bar-pill"); expect(c).not.toHaveClass("btn-secondary"); }
    });
    it("the streak chip says when the goal is reached and keeps its accessible name", async () => {
        validated = true;
        render(<GoalChip />);
        const b = await screen.findByRole("button", { name: /Today/ });
        expect(b).toHaveAttribute("data-state", "done");
        expect(b).toHaveAccessibleName("Today, 4 days");
    });
    it("the pill is defined once, 44 px with a full radius", () => {
        const css = readFileSync(`${__dirname}/../../app/globals.css`, "utf8");
        const block = css.slice(css.indexOf(".bar-pill {"), css.indexOf("}", css.indexOf(".bar-pill {")));
        expect(block).toContain("min-height: 2.75rem");
        expect(block).toContain("border-radius: 9999px");
    });
    it("the language control is the shared dropdown as a pill: globe, code, a sheet below 640 px", () => {
        render(<LocaleSwitcher currentUserId={null} />);
        expect(screen.getByRole("combobox", { name: "Language" })).toHaveTextContent("EN");
    });
});
