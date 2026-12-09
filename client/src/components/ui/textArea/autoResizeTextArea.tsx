"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react";

type Props = Omit<ComponentProps<"textarea">, "rows"> & {
    minRows?: number;
    /** `Infinity` = no cap. */
    maxRows?: number;
    resize?: "both" | "vertical" | "none";
    invalid?: boolean;
};

/** The app's one textarea (ui-components.md, Textareas): a plain bordered field with the browser's own resize grip, growing and
 *  shrinking with its text between `minRows` and `maxRows`. CSS `field-sizing: content` does the fit where it exists; elsewhere
 *  a layout effect sets the height from `scrollHeight`. A height the user dragged to becomes a floor. Looks live in `.art` (globals.css). */
export default function AutoResizeTextArea({ minRows = 3, maxRows = 12, resize = "both", invalid, className = "", style, ref, ...props }: Props) {
    const inner = useRef<HTMLTextAreaElement | null>(null);
    const lastSet = useRef<number | null>(null);
    const floor = useRef<number | null>(null);
    const [manual, setManual] = useState(false);
    const [js, setJs] = useState(false);
    const value = props.value;

    useEffect(() => { setJs(!(typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content"))); }, []);

    // A drag leaves an inline height we did not set: that height is the floor from now on.
    useEffect(() => {
        const el = inner.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(() => {
            const h = parseFloat(el.style.height);
            if (!Number.isNaN(h) && Math.abs(h - (lastSet.current ?? -1)) > 1) { floor.current = h; lastSet.current = h; setManual(true); setJs(true); }
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    useLayoutEffect(() => {
        const el = inner.current;
        if (!el || !(js || manual)) return;
        el.style.height = "auto";
        let h = el.scrollHeight + (el.offsetHeight - el.clientHeight); // content + borders; CSS min/max-height clamp it
        if (manual && Number.isFinite(maxRows)) { // a drag lifts max-height, the text alone still stops at maxRows
            const cs = getComputedStyle(el);
            const cap = parseFloat(cs.lineHeight) * maxRows + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + (el.offsetHeight - el.clientHeight);
            if (Number.isFinite(cap)) h = Math.min(h, cap);
        }
        h = Math.max(h, floor.current ?? 0);
        lastSet.current = h;
        el.style.height = `${h}px`;
    }, [value, js, manual, minRows, maxRows]);

    const rowVars = { "--rows-min": minRows, "--rows-max": Number.isFinite(maxRows) ? maxRows : 9999 } as CSSProperties;
    return (
        <textarea
            {...props}
            ref={(el) => { inner.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; }}
            rows={1}
            data-resize={resize}
            data-js={js ? "" : undefined}
            data-manual={manual ? "" : undefined}
            aria-invalid={invalid ? true : props["aria-invalid"]}
            className={`art ${className}`.trim()}
            style={{ ...rowVars, ...style }}
        />
    );
}
