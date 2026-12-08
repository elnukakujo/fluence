import { describe, expect, it } from "vitest";
import { legacyRedirects } from "./legacyRedirects";

describe("legacyRedirects", () => {
	it.each(["sources", "tags"])("/%s and everything under it moves to /library/%s", (k) => {
		expect(legacyRedirects).toContainEqual({ source: `/${k}`, destination: `/library/${k}`, permanent: true });
		expect(legacyRedirects).toContainEqual({ source: `/${k}/:path*`, destination: `/library/${k}/:path*`, permanent: true });
	});
});
