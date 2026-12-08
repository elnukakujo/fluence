// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Markdown from "./markdown";

const TABLE = "| a | b |\n|---|---|\n| 1 | 2 |";

describe("Markdown", () => {
    it("wraps every table in a horizontal scroller", () => {
        const { container } = render(<Markdown>{TABLE}</Markdown>);
        const table = container.querySelector("table")!;
        expect(table.parentElement).toHaveClass("md-table-scroll");
    });

    it("renders GFM without the caller passing the plugin", () => {
        const { container } = render(<Markdown>{"~~gone~~"}</Markdown>);
        expect(container.querySelector("del")).not.toBeNull();
    });
});
