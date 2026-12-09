// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import Loading from "./loading";

it("the loading screen is a busy main with skeleton blocks", () => {
	const { container } = render(<Loading />);
	expect(container.querySelector("main")).toHaveAttribute("aria-busy", "true");
	expect(container.querySelectorAll(".skeleton").length).toBeGreaterThan(3);
});
