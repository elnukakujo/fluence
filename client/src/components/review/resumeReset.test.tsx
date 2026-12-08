// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ listResume: vi.fn(), deleteResume: vi.fn() }));
vi.mock("@/api/review", async (orig) => ({ ...(await orig<typeof import("@/api/review")>()), ...api }));

import ResumeReset, { forgetPending } from "./resumeReset";

const entry = { scope_key: "type:vocabulary", session_id: "s1", done: 2, total: 5 };
beforeEach(() => { vi.clearAllMocks(); forgetPending(); api.listResume.mockResolvedValue([entry]); api.deleteResume.mockResolvedValue(undefined); });

describe("ResumeReset", () => {
    it("shows where the session stands and an icon-only arrow with a name", async () => {
        render(<ResumeReset languageId="l1" scope={{ scope: "type", type: "vocabulary" }} />);
        expect(await screen.findByText("Resume 2 / 5")).toBeInTheDocument();
        const arrow = screen.getByRole("button", { name: "Start over" });
        expect(arrow).not.toHaveTextContent(/\S/);          // an icon, no words
        expect(arrow.className).toContain("min-h-11");
    });
    it("renders nothing for another scope, and for free never asks the server", async () => {
        const { container, rerender } = render(<ResumeReset languageId="l1" scope={{ scope: "daily" }} />);
        await waitFor(() => expect(api.listResume).toHaveBeenCalled());
        expect(container).toBeEmptyDOMElement();
        api.listResume.mockClear();
        rerender(<ResumeReset languageId="l1" scope={{ scope: "free", ids: ["a"] }} />);
        expect(api.listResume).not.toHaveBeenCalled();
        expect(container).toBeEmptyDOMElement();
    });
    it("cancelling the confirmation deletes nothing", async () => {
        render(<ResumeReset languageId="l1" scope={{ scope: "type", type: "vocabulary" }} />);
        await userEvent.click(await screen.findByRole("button", { name: "Start over" }));
        expect(screen.getByRole("dialog")).toHaveTextContent(/all your devices/);
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(api.deleteResume).not.toHaveBeenCalled();
        expect(screen.getByText("Resume 2 / 5")).toBeInTheDocument();
    });
    it("confirming drops the pending review and the entry goes back to normal", async () => {
        render(<ResumeReset languageId="l1" scope={{ scope: "type", type: "vocabulary" }} />);
        await userEvent.click(await screen.findByRole("button", { name: "Start over" }));
        await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Start over" }));
        expect(api.deleteResume).toHaveBeenCalledWith("l1", "type:vocabulary");
        await waitFor(() => expect(screen.queryByText("Resume 2 / 5")).toBeNull());
    });
    it("a failing delete keeps the entry (nothing was discarded)", async () => {
        api.deleteResume.mockRejectedValue(new Error("x"));
        render(<ResumeReset languageId="l1" scope={{ scope: "type", type: "vocabulary" }} />);
        await userEvent.click(await screen.findByRole("button", { name: "Start over" }));
        await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Start over" }));
        await waitFor(() => expect(api.deleteResume).toHaveBeenCalled());
        expect(screen.getByText("Resume 2 / 5")).toBeInTheDocument();
    });
    it("entries on one page share one request", async () => {
        render(<><ResumeReset languageId="l1" scope={{ scope: "daily" }} /><ResumeReset languageId="l1" scope={{ scope: "lesson", lesson_id: "x" }} /></>);
        await waitFor(() => expect(api.listResume).toHaveBeenCalledTimes(1));
    });
});
