// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type DailyStats from "@/interface/dataCollection/DailyStats";
import { pick } from "@/test/selectMenu";
import PracticeHeatmap from "./practiceHeatmap";

const row = (day: string, n = 40): DailyStats => ({ created_at: `${day}T10:00:00`, items_reviewed: n, items_correct: n - 5, time_studied_ms: 600000 } as DailyStats);
const history = [row("2025-03-14"), row("2026-01-05"), row("2026-12-09", 60)];
const cells = () => screen.getAllByRole("button").filter((b) => b.hasAttribute("data-k"));
const keys = () => cells().map((c) => c.getAttribute("data-k")!).sort();   // DOM order is by weekday row
const cell = (k: string) => cells().find((c) => c.dataset.k === k)!;

describe("practice heatmap", () => {
  it("'today' is the server date, not the browser's: the last cell is the day it was given", () => {
    render(<PracticeHeatmap history={history} today="2026-12-09" />);
    expect(keys().at(-1)).toBe("2026-12-09");
    expect(screen.getByRole("button", { name: "Later period" })).toBeDisabled();
  });

  it("goes back by one period and returns with 'Back to today'", async () => {
    render(<PracticeHeatmap history={history} today="2026-12-09" />);
    await userEvent.click(screen.getByRole("button", { name: "Earlier period" }));
    expect(keys().at(-1)).toBe("2026-06-09");
    expect(screen.getByRole("button", { name: "Later period" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Back to today" }));
    expect(keys().at(-1)).toBe("2026-12-09");
  });

  it("back is disabled once the window reaches the first practice day", async () => {
    render(<PracticeHeatmap history={history} today="2026-12-09" />);
    for (let i = 0; i < 3; i++) await userEvent.click(screen.getByRole("button", { name: "Earlier period" }));
    expect(screen.getByRole("button", { name: "Earlier period" })).toBeDisabled();
  });

  it("the period menu offers recent windows and every year since the first practice", async () => {
    render(<PracticeHeatmap history={history} today="2026-12-09" />);
    await pick(screen.getByRole("combobox", { name: /Period/ }), "2025");
    expect(keys()[0]).toBe("2025-01-01");
    expect(keys().at(-1)).toBe("2025-12-31");
  });

  it("hover and focus write the day into the live readout; the default line sums the window", async () => {
    render(<PracticeHeatmap history={history} today="2026-12-09" />);
    const ro = screen.getByTestId("heatmap-readout");
    expect(ro).toHaveAttribute("aria-live", "polite");
    expect(ro).toHaveTextContent("60 answers on 1 day");
    await userEvent.hover(cell("2026-12-09"));
    expect(ro).toHaveTextContent("60 reviewed (55 correct)");
    await userEvent.hover(cell("2026-12-08"));
    expect(ro).toHaveTextContent("No practice");
  });

  it("arrow keys walk the grid: left a week, down a day", async () => {
    render(<PracticeHeatmap history={history} today="2026-12-09" />);
    cell("2026-12-09").focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toHaveAttribute("data-k", "2026-12-02");
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toHaveAttribute("data-k", "2026-12-03");
  });

  it("an empty period says so and still draws the grid", () => {
    render(<PracticeHeatmap history={[]} today="2026-12-09" />);
    expect(screen.getByText("No practice in this period")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Practice calendar" })).getAllByRole("button").length).toBeGreaterThan(80);
  });
});
