"use client";

import type { ReactNode } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import Spinner from "@/components/ui/spinner";

/** The submit button of an evaluated runner. While loading it shows the Spinner (which keeps an accessible name). */
export function CheckButton({ label, loading = false, disabled = false, type = "submit", onClick }: {
    label: string; loading?: boolean; disabled?: boolean; type?: "submit" | "button"; onClick?: () => void;
}) {
    return (
        <button type={type} className="btn btn-primary" disabled={disabled || loading} onClick={onClick}>
            {loading ? <Spinner size={24} /> : label}
        </button>
    );
}

/** The result strip of an evaluated runner (one element, never a card in the card): success or danger tone with an icon, announced to screen
 *  readers. The first paragraph is the headline; the runner supplies the lines. */
export function FeedbackPanel({ correct, children }: { correct: boolean; children: ReactNode }) {
    const Icon = correct ? CircleCheck : CircleX;
    return (
        <div role="status" data-v={correct ? "ok" : "ko"} className="xc-result">
            <Icon aria-hidden />
            <div className="xc-rbody">{children}</div>
        </div>
    );
}
