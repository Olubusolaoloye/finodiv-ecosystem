"use node";
import { v } from "convex/values";
import { action } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { SIGNED_OUT, hashSessionToken } from "./lib/auth";
import { rateLimiter, waitMessage } from "./lib/rateLimits";

const SCRYPT = { N: 16384, r: 8, p: 1, keyLength: 64 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BAD_LOGIN = "Incorrect email or password.";

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, SCRYPT.keyLength, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt}$${hash.toString("hex")}`;
}

/** Checks a password against a stored hash; `legacy` marks the old salted SHA-256 format. */
function verifyPassword(password: string, stored: string): { ok: boolean; legacy: boolean } {
  if (stored.startsWith("scrypt$")) {
    const [, n, r, p, salt, hash] = stored.split("$");
    const expected = Buffer.from(hash ?? "", "hex");
    if (!salt || expected.length === 0) return { ok: false, legacy: false };
    const actual = scryptSync(password, salt, expected.length, { N: Number(n), r: Number(r), p: Number(p) });
    return { ok: timingSafeEqual(expected, actual), legacy: false };
  }
  const [salt, hash] = stored.split(":");
  const expected = Buffer.from(hash ?? "", "hex");
  if (!salt || expected.length !== 32) return { ok: false, legacy: true };
  const actual = createHash("sha256").update(salt + ":" + password).digest();
  return { ok: timingSafeEqual(expected, actual), legacy: true };
}

// Spend the same time on unknown emails as on wrong passwords, so response
// times do not reveal which emails have accounts.
let dummyHash: string | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(16).toString("hex")));

function newSession() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashSessionToken(token) };
}

const authResult = v.object({
  userId: v.optional(v.string()),
  email: v.optional(v.string()),
  sessionToken: v.optional(v.string()),
  error: v.optional(v.string()),
});

type AuthResult = { userId?: string; email?: string; sessionToken?: string; error?: string };

export const signUp = action({
  args: {
    email: v.string(),
    password: v.string(),
    name: v.string(),
    role: v.union(v.literal("LEARNER"), v.literal("EDUCATOR"), v.literal("EMPLOYER")),
  },
  returns: authResult,
  handler: async (ctx, args): Promise<AuthResult> => {
    const email = args.email.trim().toLowerCase();
    const name = args.name.trim().slice(0, 80);
    if (!EMAIL_RE.test(email) || email.length > 254) return { error: "Enter a valid email address." };
    if (args.password.length < 8) return { error: "Use a password with at least 8 characters." };
    if (args.password.length > 200) return { error: "Use a password of 200 characters or fewer." };
    if (!name) return { error: "Enter your name." };

    const quota = await rateLimiter.limit(ctx, "signUp");
    if (!quota.ok) return { error: waitMessage(quota.retryAfter, "sign-ups right now") };

    const settings = await ctx.runQuery(api.settings.get, {});
    if (settings && !settings.allowSignups) {
      return { error: "New sign-ups are paused right now. Try again later." };
    }

    const userId = randomUUID();
    const { token, tokenHash } = newSession();
    const result = await ctx.runMutation(internal.authAccounts.register, {
      email,
      passwordHash: hashPassword(args.password),
      userId,
      name,
      role: args.role,
      tokenHash,
    });
    if (!result.ok) return { error: result.error };
    return { userId, email, sessionToken: token };
  },
});

export const signIn = action({
  args: { email: v.string(), password: v.string() },
  returns: authResult,
  handler: async (ctx, args): Promise<AuthResult> => {
    const email = args.email.trim().toLowerCase();
    // Count the attempt before checking the password, so parallel guesses cannot exceed the limit.
    const attempt = await rateLimiter.limit(ctx, "login", { key: email });
    if (!attempt.ok) return { error: waitMessage(attempt.retryAfter, "login attempts") };

    const account = await ctx.runQuery(internal.authAccounts.getForSignIn, { email });
    if (!account) {
      verifyPassword(args.password, getDummyHash());
      return { error: BAD_LOGIN };
    }

    const { ok, legacy } = verifyPassword(args.password, account.passwordHash);
    if (!ok) return { error: BAD_LOGIN };
    await rateLimiter.reset(ctx, "login", { key: email });
    if (account.status && account.status !== "active") {
      return { error: "This account is suspended. Contact support if you think this is a mistake." };
    }

    const settings = await ctx.runQuery(api.settings.get, {});
    if (settings && !settings.allowLogins && account.role !== "ADMIN") {
      return { error: "Logins are paused right now. Try again later." };
    }

    if (legacy) {
      await ctx.runMutation(internal.authAccounts.updatePasswordHash, {
        accountId: account.accountId,
        passwordHash: hashPassword(args.password),
      });
    }

    const { token, tokenHash } = newSession();
    await ctx.runMutation(internal.sessions.start, { userId: account.userId, email, tokenHash });
    return { userId: account.userId, email, sessionToken: token };
  },
});

export const changePassword = action({
  args: { sessionToken: v.string(), currentPassword: v.string(), newPassword: v.string() },
  returns: v.object({ ok: v.boolean(), error: v.optional(v.string()) }),
  handler: async (ctx, { sessionToken, currentPassword, newPassword }): Promise<{ ok: boolean; error?: string }> => {
    if (newPassword.length < 8) return { ok: false, error: "New password must be at least 8 characters." };
    if (newPassword.length > 200) return { ok: false, error: "Use a password of 200 characters or fewer." };
    if (newPassword === currentPassword) {
      return { ok: false, error: "New password must be different from the current one." };
    }

    const account = await ctx.runQuery(internal.authAccounts.getForSession, { sessionToken, now: Date.now() });
    if (!account) return { ok: false, error: SIGNED_OUT };
    const attempt = await rateLimiter.limit(ctx, "passwordCheck", { key: account.userId });
    if (!attempt.ok) return { ok: false, error: waitMessage(attempt.retryAfter) };
    if (!verifyPassword(currentPassword, account.passwordHash).ok) {
      return { ok: false, error: "Current password is incorrect." };
    }
    await rateLimiter.reset(ctx, "passwordCheck", { key: account.userId });

    await ctx.runMutation(internal.authAccounts.updatePasswordHash, {
      accountId: account.accountId,
      passwordHash: hashPassword(newPassword),
    });
    // Log out every other device that was using the old password.
    await ctx.runMutation(internal.sessions.revokeOthers, {
      userId: account.userId,
      keepTokenHash: hashSessionToken(sessionToken),
    });
    return { ok: true };
  },
});
