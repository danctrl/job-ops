import { afterEach, describe, expect, it, vi } from "vitest";
import { sendNtfy } from "./ntfy";

describe("sendNtfy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("does nothing without a topic URL", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NTFY_URL", "");
    await sendNtfy("Title", "Body");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts to the topic with the token and never throws", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NTFY_URL", "https://ntfy.example.com/jobs");
    vi.stubEnv("NTFY_TOKEN", "tk_test");
    await expect(sendNtfy("Title", "Body")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://ntfy.example.com/jobs",
      expect.objectContaining({
        body: "Body",
        headers: { Title: "Title", Authorization: "Bearer tk_test" },
      }),
    );
  });
});
