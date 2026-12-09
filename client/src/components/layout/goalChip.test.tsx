// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", async () => ({ useTranslations: (await import("@/test/intlMock")).translator }));
const getTodayHeadline = vi.fn().mockResolvedValue({ streak: 4, today: { answers: 3, min: 10, validated: false } });
const getHomeStats = vi.fn();
vi.mock("@/api/dailyStats", () => ({ getTodayHeadline: () => getTodayHeadline(), getHomeStats: () => getHomeStats() }));

import GoalChip from "./goalChip";

const chip = async () => { render(<GoalChip />); return screen.findByRole("button", { name: /Today/ }); };

describe("GoalChip", () => {
	it("asks for the light headline, never the per-language home stats (it loads on every page)", async () => {
		await chip();
		expect(getTodayHeadline).toHaveBeenCalled();
		expect(getHomeStats).not.toHaveBeenCalled();
		expect(screen.getByText("4")).toBeInTheDocument();
	});

	it("shows the stats on hover and on focus, describes the chip by them, and Escape closes", async () => {
		const b = await chip();
		expect(screen.queryByRole("tooltip")).toBeNull();
		fireEvent.mouseEnter(b);
		const tip = await screen.findByRole("tooltip");
		expect(tip).toHaveTextContent("3 / 10 answers");
		expect(tip).toHaveTextContent("7 more answers to make today a streak day");
		expect(tip).toHaveTextContent("4 days");
		expect(b).toHaveAttribute("aria-describedby", tip.id);
		fireEvent.keyDown(b, { key: "Escape" });
		await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
		fireEvent.focus(b);
		expect(await screen.findByRole("tooltip")).toBeInTheDocument();
	});

	it("Escape closes a hover-opened popover even when focus is elsewhere (WCAG 1.4.13)", async () => {
		const b = await chip();
		fireEvent.mouseEnter(b);
		await screen.findByRole("tooltip");
		fireEvent.keyDown(document.body, { key: "Escape" });
		await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
	});

	it("a tap (click) pins it open for touch, a second tap closes", async () => {
		const b = await chip();
		fireEvent.click(b);
		expect(await screen.findByRole("tooltip")).toBeInTheDocument();
		expect(b).toHaveAttribute("aria-expanded", "true");
		fireEvent.click(b);
		await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
	});

	it("says the day is done once the goal is met", async () => {
		getTodayHeadline.mockResolvedValueOnce({ streak: 5, today: { answers: 10, min: 10, validated: true } });
		const b = await chip();
		fireEvent.mouseEnter(b);
		expect(await screen.findByRole("tooltip")).toHaveTextContent("Streak day done");
	});
});
