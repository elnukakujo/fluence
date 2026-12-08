// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/api/user", () => ({ logout: vi.fn() }));

import AccountMenu from "./accountMenu";

Object.defineProperty(window, "matchMedia", { value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });

describe("AccountMenu", () => {
  it("opens with Settings + Log out and closes on Escape / outside click", () => {
    render(<AccountMenu userId="u1" />);
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(screen.getByRole("menuitem", { name: /Settings/ })).toHaveAttribute("href", "/user/u1/update");
    expect(screen.getByRole("menuitem", { name: /Log out/ })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /theme/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
