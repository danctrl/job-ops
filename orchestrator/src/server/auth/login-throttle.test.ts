import { describe, expect, it } from "vitest";
import {
  clearLoginFailures,
  isLoginBlocked,
  recordLoginFailure,
} from "./login-throttle";

describe("login throttle", () => {
  it("blocks after ten failures until the window ends", () => {
    for (let i = 0; i < 9; i++) recordLoginFailure("a", 0);
    expect(isLoginBlocked("a", 0)).toBe(false);
    recordLoginFailure("a", 0);
    expect(isLoginBlocked("a", 0)).toBe(true);
    expect(isLoginBlocked("b", 0)).toBe(false);
    expect(isLoginBlocked("a", 15 * 60_000)).toBe(false);
  });

  it("forgets failures after a success", () => {
    for (let i = 0; i < 10; i++) recordLoginFailure("c", 0);
    clearLoginFailures("c");
    expect(isLoginBlocked("c", 0)).toBe(false);
  });
});
