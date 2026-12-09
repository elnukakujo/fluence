import { beforeEach, describe, expect, it, vi } from "vitest";

const getAvailableLanguages = vi.fn().mockResolvedValue([{ id: "l1" }]);
vi.mock("@/api/language", () => ({ getAvailableLanguages: (u: string) => getAvailableLanguages(u) }));
vi.mock("@/api/review", () => ({ listResume: vi.fn().mockResolvedValue([]) }));

import { forgetPending, languagesOf } from "./pending";

describe("languagesOf", () => {
  beforeEach(() => { forgetPending(); getAvailableLanguages.mockClear(); });
  it("one request when the top bar and the Home card ask in the same burst", async () => {
    const [a, b] = await Promise.all([languagesOf("u1"), languagesOf("u1")]);
    expect(a).toEqual(b);
    expect(getAvailableLanguages).toHaveBeenCalledTimes(1);
  });
  it("asks again after a restart (forgetPending)", async () => {
    await languagesOf("u1"); forgetPending(); await languagesOf("u1");
    expect(getAvailableLanguages).toHaveBeenCalledTimes(2);
  });
});
