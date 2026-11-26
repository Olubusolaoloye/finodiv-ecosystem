import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { NOT_FOUND, getViewer, requireViewer } from "./lib/auth";

const paymentFields = {
  _id: v.id("payments"),
  _creationTime: v.number(),
  userId: v.string(),
  courseId: v.id("courses"),
  amount: v.number(),
  method: v.union(v.literal("crypto_usdt"), v.literal("fiat_paystack")),
  status: v.union(
    v.literal("pending"),
    v.literal("confirmed"),
    v.literal("failed"),
  ),
  txHash: v.optional(v.string()),
  reference: v.optional(v.string()),
};

// ── Queries ───────────────────────────────────────────────────────────────────

/** The signed-in person's confirmed payment for a course, if any. */
export const getByUserCourse = query({
  args: { sessionToken: v.string(), courseId: v.id("courses") },
  returns: v.union(v.null(), v.object(paymentFields)),
  handler: async (ctx, { sessionToken, courseId }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return null;
    const payments = await ctx.db
      .query("payments")
      .withIndex("by_userId_courseId", (q) => q.eq("userId", viewer.userId).eq("courseId", courseId))
      .take(50);
    return payments.find((p) => p.status === "confirmed") ?? null;
  },
});

/** The signed-in person's payments. */
export const getByUser = query({
  args: { sessionToken: v.string() },
  returns: v.array(v.object(paymentFields)),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return [];
    return await ctx.db
      .query("payments")
      .withIndex("by_userId", (q) => q.eq("userId", viewer.userId))
      .take(200);
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

/** Records a pending payment for the signed-in person. */
export const create = mutation({
  args: {
    sessionToken: v.string(),
    courseId: v.id("courses"),
    amount: v.number(),
    method: v.union(v.literal("crypto_usdt"), v.literal("fiat_paystack")),
    reference: v.optional(v.string()),
  },
  returns: v.id("payments"),
  handler: async (ctx, { sessionToken, courseId, amount, method, reference }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    if (!(await ctx.db.get(courseId))) throw new ConvexError(NOT_FOUND);
    if (!Number.isFinite(amount) || amount < 0) throw new ConvexError("That amount is not valid.");
    return await ctx.db.insert("payments", {
      userId: viewer.userId,
      courseId,
      amount,
      method,
      reference: reference?.trim().slice(0, 100) || undefined,
      status: "pending",
    });
  },
});

/**
 * Marks a payment as paid. Internal only: a payment must be confirmed by the
 * server after checking with Paystack or the blockchain, never by the browser.
 */
export const confirm = internalMutation({
  args: {
    paymentId: v.id("payments"),
    txHash: v.optional(v.string()),
    reference: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { paymentId, txHash, reference }) => {
    await ctx.db.patch(paymentId, {
      status: "confirmed",
      ...(txHash !== undefined && { txHash }),
      ...(reference !== undefined && { reference }),
    });
    return null;
  },
});
