import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation } from "./_generated/server";
import { SESSION_TTL_MS, hashSessionToken } from "./lib/auth";
import { getProfile } from "./lib/profileHelpers";

/**
 * Starts a session for someone whose password was just verified. Creates a
 * learner profile first if the account somehow has none.
 */
export const start = internalMutation({
  args: { userId: v.string(), email: v.string(), tokenHash: v.string() },
  returns: v.null(),
  handler: async (ctx, { userId, email, tokenHash }) => {
    if (!(await getProfile(ctx, userId))) {
      await ctx.db.insert("profiles", {
        userId,
        name: email.split("@")[0] || "Learner",
        email,
        role: "LEARNER",
        xp: 0,
        status: "active",
      });
    }
    await ctx.db.insert("sessions", { userId, tokenHash, expiresAt: Date.now() + SESSION_TTL_MS });
    return null;
  },
});

/** Ends the session that holds this token. Safe to call with an unknown token. */
export const signOut = mutation({
  args: { sessionToken: v.string() },
  returns: v.null(),
  handler: async (ctx, { sessionToken }) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", hashSessionToken(sessionToken)))
      .unique();
    if (session) await ctx.db.delete(session._id);
    return null;
  },
});

/** Ends every other session for a user, e.g. after a password change. */
export const revokeOthers = internalMutation({
  args: { userId: v.string(), keepTokenHash: v.string() },
  returns: v.null(),
  handler: async (ctx, { userId, keepTokenHash }) => {
    const sessions = await ctx.db
      .query("sessions")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(500);
    for (const session of sessions) {
      if (session.tokenHash !== keepTokenHash) await ctx.db.delete(session._id);
    }
    return null;
  },
});

/** Deletes expired sessions in batches. Run by the cron in crons.ts. */
export const deleteExpired = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const batch = await ctx.db
      .query("sessions")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", Date.now()))
      .take(500);
    for (const session of batch) await ctx.db.delete(session._id);
    if (batch.length === 500) {
      await ctx.scheduler.runAfter(0, internal.sessions.deleteExpired, {});
    }
    return null;
  },
});
