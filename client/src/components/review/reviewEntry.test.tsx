// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ listResume: vi.fn(), deleteResume: vi.fn() }));
vi.mock("@/api/review", async (orig) => ({ ...(await orig<typeof import("@/api/review")>()), ...api }));

import ReviewEntry from "./reviewEntry";
import { forgetPending } from "@/lib/review/pending";

const entry = { scope_key: "type:vocabulary", session_id: "s1", done: 2, total: 5, name: null };
const entryEl = (over: Partial<Parameters<typeof ReviewEntry>[0]> = {}) => <ReviewEntry languageId="l1" href="/go" {...over}>Review 5 cards</ReviewEntry>;
beforeEach(() => { vi.clearAllMocks(); forgetPending(); api.listResume.mockResolvedValue([entry]); api.deleteResume.mockImplementation(async () => { api.listResume.mockResolvedValue([]); }); });       // the server forgets it

describe("ReviewEntry: one pending review per language", () => {
    it("idle: the normal link, and it is the only one (no pending review)", async () => {
        api.listResume.mockResolvedValue([]);
        render(entryEl());
        await waitFor(() => expect(api.listResume).toHaveBeenCalled());
        expect(screen.getByRole("link", { name: "Review 5 cards" })).toHaveAttribute("href", "/go");
        expect(screen.queryByRole("button", { name: /^Start over/ })).toBeNull();
    });
    it("loading and a failing list both leave the normal link (it resumes anyway: the queue page asks the server)", async () => {
        api.listResume.mockRejectedValue(new Error("x"));
        render(entryEl());
        expect(screen.getByRole("link", { name: "Review 5 cards" })).toBeInTheDocument();
        await waitFor(() => expect(api.listResume).toHaveBeenCalled());
        expect(screen.getByRole("link", { name: "Review 5 cards" })).toBeInTheDocument();
    });
    it("pending: the link is REPLACED by 'Resume review' naming what is pending, 2/5, and an attached icon-only 44 px arrow", async () => {
        render(entryEl());
        const resume = await screen.findByRole("link", { name: "Resume review, Type · Vocabulary, 2 of 5 answered" });
        expect(screen.queryByText("Review 5 cards")).toBeNull();
        expect(resume).toHaveAttribute("href", "/languages/l1/review/queue?scope=type&type=vocabulary");      // the pending scope, not this entry's
        expect(resume).toHaveTextContent("Resume review");
        expect(resume).toHaveTextContent("Type · Vocabulary");
        expect(resume).toHaveTextContent("2/5");
        const arrow = within(screen.getByRole("group", { name: "Resume review: Type · Vocabulary" })).getByRole("button", { name: "Start over: Type · Vocabulary" });
        expect(arrow).not.toHaveTextContent(/\S/);
        expect(arrow.className).toContain("min-h-11");
        expect(arrow.className).toContain("min-w-11");
        expect(resume.className).toContain("min-h-11");
    });
    it.each([
        ["daily", null, 3, "Daily review", "/languages/l1/review"],
        ["lesson:les1", "Greetings", 3, "Lesson · Greetings", "/languages/l1/review/queue?scope=lesson&lesson_id=les1"],
        ["tag:t1", "food", 3, "Tag · food", "/languages/l1/review/queue?scope=tag&tag_id=t1"],
        ["source:s1", null, 3, "Source", "/languages/l1/review/queue?scope=source&source_id=s1"],
        ["free", null, 5, "Custom · 5 items", "/languages/l1/review/queue?scope=free&resume=1"],
    ])("names a %s review (%s) as '%s' and resumes it", async (scope_key, name, total, what, href) => {
        api.listResume.mockResolvedValue([{ ...entry, scope_key, name, total }]);
        render(entryEl());
        expect(await screen.findByRole("link", { name: `Resume review, ${what}, 2 of ${total} answered` })).toHaveAttribute("href", href);
    });
    it("every entry of the language turns into the Resume button, whatever its own scope; hideWhenPending ones disappear", async () => {
        render(<><ReviewEntry languageId="l1" href="/a">A</ReviewEntry><ReviewEntry hideWhenPending languageId="l1" href="/custom">Custom review</ReviewEntry></>);
        await screen.findByRole("link", { name: /^Resume review/ });
        expect(screen.getAllByRole("link", { name: /^Resume review/ })).toHaveLength(1);
        expect(screen.queryByText("A")).toBeNull();
        expect(screen.queryByText("Custom review")).toBeNull();
    });
    it("a restart on one entry brings back the others of the page (the Custom review button returns with the Review link)", async () => {
        render(<><ReviewEntry languageId="l1" href="/a">A</ReviewEntry><ReviewEntry hideWhenPending languageId="l1" href="/custom">Custom review</ReviewEntry></>);
        api.listResume.mockResolvedValue([]);                       // what the server answers once the review is dropped
        await userEvent.click(await screen.findByRole("button", { name: /^Start over/ }));
        await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Start over" }));
        expect(await screen.findByRole("link", { name: "Custom review" })).toHaveAttribute("href", "/custom");
        expect(screen.getByRole("link", { name: "A" })).toBeInTheDocument();
    });
    it("hideWhenPending still shows its link when nothing is pending", async () => {
        api.listResume.mockResolvedValue([]);
        render(entryEl({ hideWhenPending: true }));
        await waitFor(() => expect(api.listResume).toHaveBeenCalled());
        expect(screen.getByRole("link", { name: "Review 5 cards" })).toBeInTheDocument();
    });
    it("context (the language) leads the second line, withNote tells how to get another review", async () => {
        render(entryEl({ context: "Mandarin", withNote: true }));
        expect(await screen.findByRole("link", { name: "Resume review, Mandarin · Type · Vocabulary, 2 of 5 answered" })).toBeInTheDocument();
        expect(screen.getByText("For a different review, start this one over (↺) first.")).toBeInTheDocument();
    });
    it("cancelling the confirmation deletes nothing", async () => {
        render(entryEl());
        await userEvent.click(await screen.findByRole("button", { name: /^Start over/ }));
        expect(screen.getByRole("dialog")).toHaveTextContent(/“Type · Vocabulary” \(2\/5\) on all your devices/);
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
        render(<><ReviewEntry languageId="l1" href="/a">A</ReviewEntry><ReviewEntry languageId="l1" href="/b">B</ReviewEntry></>);
        await waitFor(() => expect(api.listResume).toHaveBeenCalledTimes(1));
    });
});
