import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { SESSION_TTL_MS, hashSessionToken } from "./lib/auth";
import { getProfile } from "./lib/profileHelpers";

const signupRole = v.union(v.literal("LEARNER"), v.literal("EDUCATOR"), v.literal("EMPLOYER"));

/** What the sign-in action needs to verify a password and decide whether to let the person in. */
export const getForSignIn = internalQuery({
  args: { email: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      accountId: v.id("authAccounts"),
      userId: v.string(),
      passwordHash: v.string(),
      role: v.optional(v.string()),
      status: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, { email }) => {
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (!account) return null;
    const profile = await getProfile(ctx, account.userId);
    return {
      accountId: account._id,
      userId: account.userId,
      passwordHash: account.passwordHash,
      role: profile?.role,
      status: profile?.status,
    };
  },
});

/**
 * The password account behind a session token. The calling action passes the
 * current time because queries cannot read the clock.
 */
export const getForSession = internalQuery({
  args: { sessionToken: v.string(), now: v.number() },
  returns: v.union(
    v.null(),
    v.object({ accountId: v.id("authAccounts"), userId: v.string(), passwordHash: v.string() }),
  ),
  handler: async (ctx, { sessionToken, now }) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", hashSessionToken(sessionToken)))
      .unique();
    if (!session || session.expiresAt <= now) return null;
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("by_userId", (q) => q.eq("userId", session.userId))
      .first();
    return account ? { accountId: account._id, userId: account.userId, passwordHash: account.passwordHash } : null;
  },
});

/**
 * Creates the account, profile and first session in one transaction, so two
 * sign-ups racing for the same email cannot both succeed.
 */
export const register = internalMutation({
  args: {
    email: v.string(),
    passwordHash: v.string(),
    userId: v.string(),
    name: v.string(),
    role: signupRole,
    tokenHash: v.string(),
  },
  returns: v.union(v.object({ ok: v.literal(true) }), v.object({ ok: v.literal(false), error: v.string() })),
  handler: async (ctx, args) => {
    const taken = await ctx.db
      .query("authAccounts")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();
    if (taken) {
      return { ok: false as const, error: "An account with this email already exists. Log in instead." };
    }
    await ctx.db.insert("authAccounts", { email: args.email, passwordHash: args.passwordHash, userId: args.userId });
    await ctx.db.insert("profiles", {
      userId: args.userId,
      name: args.name,
      email: args.email,
      role: args.role,
      xp: 0,
      status: "active",
    });
    await ctx.db.insert("sessions", { userId: args.userId, tokenHash: args.tokenHash, expiresAt: Date.now() + SESSION_TTL_MS });
    return { ok: true as const };
  },
});

export const updatePasswordHash = internalMutation({
  args: { accountId: v.id("authAccounts"), passwordHash: v.string() },
  returns: v.null(),
  handler: async (ctx, { accountId, passwordHash }) => {
    await ctx.db.patch(accountId, { passwordHash });
    return null;
  },
});
