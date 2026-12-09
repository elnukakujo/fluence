// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Field from "../field";
import AutoResizeTextArea from "./autoResizeTextArea";

// jsdom has no layout: scrollHeight / offset / client heights are stubbed, ResizeObserver is a fake.
let content = 100;
let observers: Array<() => void> = [];
const proto = HTMLElement.prototype;

beforeEach(() => {
    content = 100;
    observers = [];
    Object.defineProperty(proto, "scrollHeight", { configurable: true, get: () => content });
    Object.defineProperty(proto, "offsetHeight", { configurable: true, get: () => 102 });
    Object.defineProperty(proto, "clientHeight", { configurable: true, get: () => 100 });
    vi.stubGlobal("CSS", { supports: () => false }); // no field-sizing: the JS fit runs
    vi.stubGlobal("ResizeObserver", class { constructor(cb: () => void) { observers.push(cb); } observe() {} disconnect() {} });
});
afterEach(() => { vi.unstubAllGlobals(); });

function Controlled(props: Partial<React.ComponentProps<typeof AutoResizeTextArea>>) {
    const [v, setV] = useState("");
    return <AutoResizeTextArea aria-label="t" value={v} onChange={(e) => setV(e.target.value)} {...props} />;
}
const box = () => screen.getByLabelText("t") as HTMLTextAreaElement;
const type = (v: string) => fireEvent.change(box(), { target: { value: v } });

describe("AutoResizeTextArea", () => {
    it("renders one real textarea with its props passed through", () => {
        const ref = createRef<HTMLTextAreaElement>();
        render(<Field label="Notes" error="Bad"><AutoResizeTextArea ref={ref} value="" onChange={() => {}} placeholder="p" maxLength={9} className="extra" /></Field>);
        const t = screen.getByLabelText("Notes");
        expect(t.tagName).toBe("TEXTAREA");
        expect(ref.current).toBe(t);
        expect(t).toHaveAttribute("rows", "1");
        expect(t).toHaveAttribute("placeholder", "p");
        expect(t).toHaveClass("art", "extra");
        expect(t).toHaveAttribute("aria-invalid", "true");
        expect(t).toHaveAccessibleDescription("Bad");
    });

    it("exposes rows, resize and state as attributes the CSS reads", () => {
        render(<Controlled minRows={2} maxRows={6} resize="vertical" invalid disabled />);
        expect(box().style.getPropertyValue("--rows-min")).toBe("2");
        expect(box().style.getPropertyValue("--rows-max")).toBe("6");
        expect(box()).toHaveAttribute("data-resize", "vertical");
        expect(box()).toHaveAttribute("aria-invalid", "true");
        expect(box()).toBeDisabled();
    });

    it("defaults to 3 to 12 rows, both axes; maxRows Infinity means no cap", () => {
        const { rerender } = render(<Controlled />);
        expect(box().style.getPropertyValue("--rows-min")).toBe("3");
        expect(box().style.getPropertyValue("--rows-max")).toBe("12");
        expect(box()).toHaveAttribute("data-resize", "both");
        rerender(<Controlled maxRows={Infinity} />);
        expect(box().style.getPropertyValue("--rows-max")).toBe("9999");
    });

    it("fallback fit: follows the content height (plus borders), grows and shrinks", () => {
        render(<Controlled />);
        expect(box()).toHaveAttribute("data-js");
        content = 200; type("a\nb\nc");
        expect(box().style.height).toBe("202px");
        content = 80; type("a");
        expect(box().style.height).toBe("82px");
    });

    it("uses CSS alone where field-sizing exists", () => {
        vi.stubGlobal("CSS", { supports: () => true });
        render(<Controlled />);
        content = 300; type("a\nb");
        expect(box()).not.toHaveAttribute("data-js");
        expect(box().style.height).toBe("");
    });

    it("keeps the height the user dragged to as a floor, and a later drag moves it", () => {
        render(<Controlled />);
        content = 100; type("x");
        box().style.height = "400px"; act(() => observers.forEach((f) => f())); // a user drag
        expect(box()).toHaveAttribute("data-manual");
        content = 50; type("y");
        expect(box().style.height).toBe("400px"); // never below the floor
        content = 600; type("z");
        expect(box().style.height).toBe("602px"); // grows past it when the text no longer fits
        box().style.height = "150px"; act(() => observers.forEach((f) => f()));
        content = 50; type("w");
        expect(box().style.height).toBe("150px"); // second drag moved the floor
    });

    it("is IME safe: composition never touches the value or the Enter key", () => {
        const onKeyDown = vi.fn();
        const onChange = vi.fn();
        render(<AutoResizeTextArea aria-label="t" value="" onChange={onChange} onKeyDown={onKeyDown} />);
        fireEvent.compositionStart(box());
        content = 150;
        fireEvent.input(box(), { target: { value: "你好" } });
        fireEvent.keyDown(box(), { key: "Enter" });
        fireEvent.compositionEnd(box());
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onKeyDown.mock.calls[0][0].defaultPrevented).toBe(false);
        expect(box().value).toBe(""); // controlled: the component sets no value of its own
    });

    it("keeps the review keyboard guard off while typing in it", () => {
        render(<Controlled />);
        expect(box().closest("input, textarea")).toBe(box());
    });
});
