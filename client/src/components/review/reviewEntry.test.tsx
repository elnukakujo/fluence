// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ listResume: vi.fn(), deleteResume: vi.fn() }));
vi.mock("@/api/review", async (orig) => ({ ...(await orig<typeof import("@/api/review")>()), ...api }));

import ReviewEntry, { forgetPending } from "./reviewEntry";

const entry = { scope_key: "type:vocabulary", session_id: "s1", done: 2, total: 5 };
const scope = { scope: "type", type: "vocabulary" } as const;
const entryEl = (over: Partial<Parameters<typeof ReviewEntry>[0]> = {}) => <ReviewEntry languageId="l1" scope={scope} href="/go" {...over}>Review 5 cards</ReviewEntry>;
beforeEach(() => { vi.clearAllMocks(); forgetPending(); api.listResume.mockResolvedValue([entry]); api.deleteResume.mockResolvedValue(undefined); });

describe("ReviewEntry", () => {
    it("idle: the normal link, and it is the only one (no pending session)", async () => {
        api.listResume.mockResolvedValue([]);
        render(entryEl());
        await waitFor(() => expect(api.listResume).toHaveBeenCalled());
        expect(screen.getByRole("link", { name: "Review 5 cards" })).toHaveAttribute("href", "/go");
        expect(screen.queryByRole("button", { name: "Start over" })).toBeNull();
    });
    it("loading and a failing list both leave the normal link (it resumes anyway: the queue page asks the server)", async () => {
        api.listResume.mockRejectedValue(new Error("x"));
        render(entryEl());
        expect(screen.getByRole("link", { name: "Review 5 cards" })).toBeInTheDocument();
        await waitFor(() => expect(api.listResume).toHaveBeenCalled());
        expect(screen.getByRole("link", { name: "Review 5 cards" })).toBeInTheDocument();
    });
    it("pending: the Review link is REPLACED by 'Resume review · 2/5' and an attached icon-only arrow; no loose text", async () => {
        render(entryEl());
        const resume = await screen.findByRole("link", { name: "Resume review, 2 of 5 answered" });
        expect(screen.queryByText("Review 5 cards")).toBeNull();
        expect(resume).toHaveAttribute("href", "/go");
        expect(resume).toHaveTextContent("Resume review");
        expect(resume).toHaveTextContent("2/5");
        const group = screen.getByRole("group", { name: "Resume review" });
        const arrow = within(group).getByRole("button", { name: "Start over: Resume review" });
        expect(arrow).not.toHaveTextContent(/\S/);
        expect(arrow.className).toContain("min-h-11");
        expect(arrow.className).toContain("min-w-11");
        expect(resume.className).toContain("min-h-11");
    });
    it("resumeLabel and resumeHref override the label and the target (custom review)", async () => {
        api.listResume.mockResolvedValue([{ ...entry, scope_key: "free" }]);
        render(entryEl({ scope: { scope: "free", ids: [] }, resumeLabel: "Resume custom review", resumeHref: "/resume" }));
        expect(await screen.findByRole("link", { name: "Resume custom review, 2 of 5 answered" })).toHaveAttribute("href", "/resume");
    });
    it("hideIdle renders nothing until something is pending", async () => {
        api.listResume.mockResolvedValue([]);
        const { container } = render(entryEl({ hideIdle: true }));
        await waitFor(() => expect(api.listResume).toHaveBeenCalled());
        expect(container).toBeEmptyDOMElement();
    });
    it("another scope's session does not turn this entry into a resume", async () => {
        api.listResume.mockResolvedValue([{ ...entry, scope_key: "daily" }]);
        render(entryEl());
        await waitFor(() => expect(api.listResume).toHaveBeenCalled());
        expect(screen.getByRole("link", { name: "Review 5 cards" })).toBeInTheDocument();
    });
    it("cancelling the confirmation deletes nothing", async () => {
        render(entryEl());
        await userEvent.click(await screen.findByRole("button", { name: /^Start over/ }));
        expect(screen.getByRole("dialog")).toHaveTextContent(/all your devices/);
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(api.deleteResume).not.toHaveBeenCalled();
        expect(screen.getByRole("link", { name: /Resume review/ })).toBeInTheDocument();
    });
    it("confirming drops the pending review, the normal link returns and takes the focus", async () => {
        render(entryEl());
        await userEvent.click(await screen.findByRole("button", { name: /^Start over/ }));
        await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Start over" }));
        expect(api.deleteResume).toHaveBeenCalledWith("l1", "type:vocabulary");
        const back = await screen.findByRole("link", { name: "Review 5 cards" });
        await waitFor(() => expect(back).toHaveFocus());
    });
    it("a failing delete keeps the entry, says so, and nothing was discarded", async () => {
        api.deleteResume.mockRejectedValue(new Error("x"));
        render(entryEl());
        await userEvent.click(await screen.findByRole("button", { name: /^Start over/ }));
        await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Start over" }));
        expect(await screen.findByRole("alert")).toHaveTextContent(/Couldn't start over/);
        expect(screen.getByRole("link", { name: /Resume review/ })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /^Start over/ })).toBeEnabled();
    });
    it("entries on one page share one request", async () => {
        render(<><ReviewEntry languageId="l1" scope={{ scope: "daily" }} href="/a">A</ReviewEntry><ReviewEntry languageId="l1" scope={{ scope: "lesson", lesson_id: "x" }} href="/b">B</ReviewEntry></>);
        await waitFor(() => expect(api.listResume).toHaveBeenCalledTimes(1));
    });
});
