// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { pick } from "@/test/selectMenu";

const refresh = vi.fn();
let natives: string[] = [];
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("next-intl", async () => ({
  useLocale: () => "en",
  useTranslations: (await import("@/test/intlMock")).translator,
}));
vi.mock("@/api/user", () => ({
  getUserById: async () => ({ preferences: { native_language_iso639_2: natives } }),
}));

import LocaleSwitcher from "./localeSwitcher";

const box = () => screen.getByRole("combobox", { name: "Language" });

describe("LocaleSwitcher (interface language, the shared dropdown)", () => {
  beforeEach(() => { refresh.mockClear(); document.cookie = "NEXT_LOCALE=; max-age=0"; });

  it("shows the code of the interface language on the control", () => {
    render(<LocaleSwitcher currentUserId={null} />);
    expect(screen.getByText("EN")).toBeInTheDocument();
    expect(box()).toBeInTheDocument();
  });

  it("splits recommended and other languages into sections", async () => {
    natives = ["eng", "fra"];
    render(<LocaleSwitcher currentUserId="u1" />);
    await waitFor(async () => { await userEvent.click(box()); expect(screen.queryByText("Your languages · recommended")).not.toBeNull(); await userEvent.keyboard("{Escape}"); });
    await userEvent.click(box());
    const list = await screen.findByRole("listbox");
    expect(within(list).getByText("Other languages")).toBeInTheDocument();
    expect(within(list).getAllByRole("option").map((o) => o.textContent)).toEqual(["ENEnglish", "FRFrançais", "ZH中文"]);
  });

  it("sets the cookie and refreshes on selection", async () => {
    natives = [];
    render(<LocaleSwitcher currentUserId={null} />);
    await pick(box(), /中文/);
    expect(document.cookie).toContain("NEXT_LOCALE=zh");
    expect(refresh).toHaveBeenCalled();
  });
});
