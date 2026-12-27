/**
 * Slows password guessing: after 10 failures for one client and username,
 * sign-in is refused until the 15 minute window ends.
 *
 * shortcut: counts live in this process; use a shared store if the server is
 * ever run more than once.
 */

const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60_000;

const failures = new Map<string, { count: number; resetAt: number }>();

export function isLoginBlocked(key: string, now = Date.now()): boolean {
  const entry = failures.get(key);
  return !!entry && entry.resetAt > now && entry.count >= MAX_FAILURES;
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  for (const [other, entry] of failures) {
    if (entry.resetAt <= now) failures.delete(other);
  }
  const entry = failures.get(key);
  if (entry) entry.count += 1;
  else failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
}

export function clearLoginFailures(key: string): void {
  failures.delete(key);
}
