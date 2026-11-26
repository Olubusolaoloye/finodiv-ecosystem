import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import {
  getOrCreateConversation,
  isParticipant,
  postDirectMessage,
} from "./lib/conversations";
import { publicProfileSummary } from "./lib/profileHelpers";
import { getViewer, requireViewer } from "./lib/auth";

const conversationSummary = v.object({
  _id: v.id("conversations"),
  otherUserId: v.string(),
  otherName: v.string(),
  otherRole: v.string(),
  otherAvatar: v.optional(v.string()),
  jobTitle: v.optional(v.string()),
  lastMessageAt: v.number(),
  lastMessagePreview: v.string(),
  lastSenderId: v.optional(v.string()),
  unread: v.number(),
});

async function recentConversations(ctx: QueryCtx, userId: string, limit: number) {
  const [asA, asB] = await Promise.all([
    ctx.db
      .query("conversations")
      .withIndex("by_userA_lastMessageAt", (q) => q.eq("userA", userId))
      .order("desc")
      .take(limit),
    ctx.db
      .query("conversations")
      .withIndex("by_userB_lastMessageAt", (q) => q.eq("userB", userId))
      .order("desc")
      .take(limit),
  ]);
  return [...asA, ...asB].sort((a, b) => b.lastMessageAt - a.lastMessageAt).slice(0, limit);
}

// ── Queries ───────────────────────────────────────────────────────────────────

/** The signed-in person's conversations, newest first. */
export const listConversations = query({
  args: { sessionToken: v.string() },
  returns: v.array(conversationSummary),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return [];
    const userId = viewer.userId;
    const convos = await recentConversations(ctx, userId, 50);

    return await Promise.all(
      convos.map(async (c) => {
        const otherUserId = c.userA === userId ? c.userB : c.userA;
        const other = await publicProfileSummary(ctx, otherUserId);
        const job = c.jobId ? await ctx.db.get(c.jobId) : null;
        return {
          _id: c._id,
          otherUserId,
          otherName: other.name,
          otherRole: other.role,
          otherAvatar: other.avatarUrl,
          jobTitle: job ? `${job.title} at ${job.company}` : undefined,
          lastMessageAt: c.lastMessageAt,
          lastMessagePreview: c.lastMessagePreview,
          lastSenderId: c.lastSenderId,
          unread: c.userA === userId ? c.unreadA : c.unreadB,
        };
      }),
    );
  },
});

export const unreadTotal = query({
  args: { sessionToken: v.string() },
  returns: v.number(),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return 0;
    const convos = await recentConversations(ctx, viewer.userId, 100);
    return convos.reduce((sum, c) => sum + (c.userA === viewer.userId ? c.unreadA : c.unreadB), 0);
  },
});

/** Messages in a conversation the signed-in person is part of. */
export const listMessages = query({
  args: { sessionToken: v.string(), conversationId: v.id("conversations") },
  returns: v.array(
    v.object({
      _id: v.id("directMessages"),
      _creationTime: v.number(),
      userId: v.string(),
      content: v.string(),
      imageUrl: v.optional(v.string()),
      audioUrl: v.optional(v.string()),
      audioDuration: v.optional(v.number()),
      userName: v.string(),
      userRole: v.string(),
      userAvatar: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, { sessionToken, conversationId }) => {
    const viewer = await getViewer(ctx, sessionToken);
    const convo = await ctx.db.get(conversationId);
    if (!viewer || !convo || !isParticipant(convo, viewer.userId)) return [];

    const recent = await ctx.db
      .query("directMessages")
      .withIndex("by_conversationId", (q) => q.eq("conversationId", conversationId))
      .order("desc")
      .take(200);

    const [profA, profB] = await Promise.all([
      publicProfileSummary(ctx, convo.userA),
      publicProfileSummary(ctx, convo.userB),
    ]);

    return await Promise.all(
      recent.reverse().map(async (m) => {
        const prof = m.senderId === convo.userA ? profA : profB;
        return {
          _id: m._id,
          _creationTime: m._creationTime,
          userId: m.senderId,
          content: m.content,
          imageUrl: m.imageStorageId
            ? ((await ctx.storage.getUrl(m.imageStorageId)) ?? undefined)
            : undefined,
          audioUrl: m.audioStorageId
            ? ((await ctx.storage.getUrl(m.audioStorageId)) ?? undefined)
            : undefined,
          audioDuration: m.audioDuration,
          userName: prof.name,
          userRole: prof.role,
          userAvatar: prof.avatarUrl,
        };
      }),
    );
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

/** Opens (or reopens) a 1:1 conversation between the signed-in person and someone else. */
export const startConversation = mutation({
  args: {
    sessionToken: v.string(),
    otherUserId: v.string(),
    jobId: v.optional(v.id("jobs")),
  },
  returns: v.id("conversations"),
  handler: async (ctx, { sessionToken, otherUserId, jobId }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const other = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", otherUserId))
      .unique();
    if (!other || other.status !== "active") throw new ConvexError("User not found");
    // Only link a job that exists and involves one of the two people.
    const job = jobId ? await ctx.db.get(jobId) : null;
    const linkedJob = job && (job.postedBy === viewer.userId || job.postedBy === otherUserId) ? job._id : undefined;
    return await getOrCreateConversation(ctx, viewer.userId, otherUserId, linkedJob);
  },
});

export const send = mutation({
  args: {
    sessionToken: v.string(),
    conversationId: v.id("conversations"),
    content: v.string(),
    imageStorageId: v.optional(v.id("_storage")),
    audioStorageId: v.optional(v.id("_storage")),
    audioDuration: v.optional(v.number()),
  },
  returns: v.id("directMessages"),
  handler: async (ctx, { sessionToken, conversationId, ...message }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    // postDirectMessage checks the sender is part of the conversation.
    return await postDirectMessage(ctx, conversationId, viewer.userId, message);
  },
});

export const markRead = mutation({
  args: { sessionToken: v.string(), conversationId: v.id("conversations") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, conversationId }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const convo = await ctx.db.get(conversationId);
    if (!convo || !isParticipant(convo, viewer.userId)) return null;
    if (convo.userA === viewer.userId && convo.unreadA > 0) {
      await ctx.db.patch(conversationId, { unreadA: 0 });
    } else if (convo.userB === viewer.userId && convo.unreadB > 0) {
      await ctx.db.patch(conversationId, { unreadB: 0 });
    }
    return null;
  },
});
