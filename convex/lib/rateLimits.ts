import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";

// Limits are consumed before the password is checked, so a burst of parallel
// guesses cannot slip past the count. A successful login or password check
// resets its counter, so people who get it right are never held up.
export const rateLimiter = new RateLimiter(components.rateLimiter, {
  // Login attempts per email address, known or not, so the limit does not
  // reveal which emails have accounts.
  login: { kind: "fixed window", rate: 5, period: 15 * MINUTE },
  // "Current password" checks when changing a password, per account.
  passwordCheck: { kind: "fixed window", rate: 5, period: 15 * MINUTE },
  // New accounts across the whole platform: bursts of up to 30, then one
  // every 6 seconds. Slows scripted mass sign-ups.
  signUp: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 30 },
});

export function waitMessage(retryAfterMs: number | undefined, what = "attempts") {
  const minutes = Math.max(1, Math.ceil((retryAfterMs ?? MINUTE) / MINUTE));
  return `Too many ${what}. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
