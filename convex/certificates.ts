import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { NOT_ALLOWED, NOT_FOUND, requireViewer } from "./lib/auth";

const certFields = {
  _id: v.id("certificates"),
  _creationTime: v.number(),
  userId: v.string(),
  courseId: v.id("courses"),
  walletAddress: v.optional(v.string()),
  tokenId: v.optional(v.string()),
  txHash: v.optional(v.string()),
  status: v.union(
    v.literal("unclaimed"),
    v.literal("minting"),
    v.literal("minted"),
  ),
  issuedAt: v.optional(v.number()),
};

// ── Queries ───────────────────────────────────────────────────────────────────
// Certificates are public credentials: profiles show them and employers verify them.

export const getForUser = query({
  args: { userId: v.string() },
  returns: v.array(v.object(certFields)),
  handler: async (ctx, { userId }) => {
    return await ctx.db
      .query("certificates")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(200);
  },
});

export const getForUserCourse = query({
  args: { userId: v.string(), courseId: v.id("courses") },
  returns: v.union(v.null(), v.object(certFields)),
  handler: async (ctx, { userId, courseId }) => {
    return await ctx.db
      .query("certificates")
      .withIndex("by_userId_courseId", (q) =>
        q.eq("userId", userId).eq("courseId", courseId),
      )
      .unique();
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

export const issue = internalMutation({
  args: { userId: v.string(), courseId: v.id("courses") },
  returns: v.id("certificates"),
  handler: async (ctx, { userId, courseId }) => {
    const existing = await ctx.db
      .query("certificates")
      .withIndex("by_userId_courseId", (q) =>
        q.eq("userId", userId).eq("courseId", courseId),
      )
      .unique();
    if (existing) return existing._id;

    return await ctx.db.insert("certificates", {
      userId,
      courseId,
      status: "unclaimed",
      issuedAt: Date.now(),
    });
  },
});

/** The certificate's owner asks for it to be minted to their wallet. */
export const startMinting = mutation({
  args: {
    sessionToken: v.string(),
    certificateId: v.id("certificates"),
    walletAddress: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { sessionToken, certificateId, walletAddress }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const cert = await ctx.db.get(certificateId);
    if (!cert) throw new ConvexError(NOT_FOUND);
    if (cert.userId !== viewer.userId) throw new ConvexError(NOT_ALLOWED);
    if (cert.status !== "unclaimed") throw new ConvexError("This certificate is already being minted.");
    if (!/^0x[0-9a-fA-F]{40}$/.test(walletAddress)) throw new ConvexError("That is not a valid wallet address.");
    await ctx.db.patch(certificateId, { status: "minting", walletAddress });
    return null;
  },
});

export const confirmMinted = internalMutation({
  args: {
    certificateId: v.id("certificates"),
    tokenId: v.string(),
    txHash: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { certificateId, tokenId, txHash }) => {
    await ctx.db.patch(certificateId, {
      status: "minted",
      tokenId,
      txHash,
    });
    return null;
  },
});
