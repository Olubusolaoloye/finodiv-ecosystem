import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { publicProfileSummary } from "./lib/profileHelpers";
import { NOT_ALLOWED, NOT_FOUND, getViewer, isStaff, requireViewer } from "./lib/auth";

const MAX_MESSAGE_LENGTH = 4000;

const roomFields = v.object({
  _id: v.id("chatRooms"),
  _creationTime: v.number(),
  name: v.string(),
  slug: v.string(),
  description: v.string(),
  iconColor: v.string(),
  isActive: v.boolean(),
  createdBy: v.optional(v.string()),
});

// Storage ids stay on the server; clients only ever get signed URLs.
const messageFields = v.object({
  _id: v.id("communityMessages"),
  _creationTime: v.number(),
  roomId: v.id("chatRooms"),
  userId: v.string(),
  content: v.string(),
  audioDuration: v.optional(v.number()),
  isPinned: v.boolean(),
});

const toMessage = (m: Doc<"communityMessages">) => ({
  _id: m._id,
  _creationTime: m._creationTime,
  roomId: m.roomId,
  userId: m.userId,
  content: m.content,
  audioDuration: m.audioDuration,
  isPinned: m.isPinned,
});

// ── Queries ───────────────────────────────────────────────────────────────────

export const listRooms = query({
  args: {},
  returns: v.array(roomFields),
  handler: async (ctx) => {
    return await ctx.db
      .query("chatRooms")
      .withIndex("by_isActive", (q) => q.eq("isActive", true))
      .take(200);
  },
});

export const getRoomBySlug = query({
  args: { slug: v.string() },
  returns: v.union(v.null(), roomFields),
  handler: async (ctx, { slug }) => {
    return await ctx.db
      .query("chatRooms")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
  },
});

export const listMessages = query({
  args: { roomId: v.id("chatRooms"), limit: v.optional(v.number()) },
  returns: v.array(messageFields),
  handler: async (ctx, { roomId, limit }) => {
    const rows = await ctx.db
      .query("communityMessages")
      .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
      .order("desc")
      .take(Math.min(limit ?? 100, 200));
    return rows.map(toMessage);
  },
});

export const listPinnedMessages = query({
  args: { roomId: v.id("chatRooms") },
  returns: v.array(messageFields),
  handler: async (ctx, { roomId }) => {
    const rows = await ctx.db
      .query("communityMessages")
      .withIndex("by_roomId_pinned", (q) => q.eq("roomId", roomId).eq("isPinned", true))
      .take(50);
    return rows.map(toMessage);
  },
});

/** Rooms the signed-in person has joined. */
export const getUserMemberships = query({
  args: { sessionToken: v.string() },
  returns: v.array(v.id("chatRooms")),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return [];
    const memberships = await ctx.db
      .query("roomMemberships")
      .withIndex("by_userId", (q) => q.eq("userId", viewer.userId))
      .take(500);
    return memberships.map((m) => m.roomId);
  },
});

export const listMessagesWithProfiles = query({
  args: { roomId: v.id("chatRooms"), limit: v.optional(v.number()) },
  returns: v.array(
    v.object({
      _id: v.id("communityMessages"),
      _creationTime: v.number(),
      roomId: v.id("chatRooms"),
      userId: v.string(),
      content: v.string(),
      audioDuration: v.optional(v.number()),
      imageUrl: v.optional(v.string()),
      audioUrl: v.optional(v.string()),
      isPinned: v.boolean(),
      userName: v.string(),
      userRole: v.string(),
      userAvatar: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, { roomId, limit }) => {
    // The newest messages, shown oldest first.
    const recent = await ctx.db
      .query("communityMessages")
      .withIndex("by_roomId", (q) => q.eq("roomId", roomId))
      .order("desc")
      .take(Math.min(limit ?? 200, 200));
    const messages = recent.reverse();

    const userIds = [...new Set(messages.map((m) => m.userId))];
    const summaries = await Promise.all(userIds.map((uid) => publicProfileSummary(ctx, uid)));
    const profileMap = new Map(userIds.map((uid, i) => [uid, summaries[i]]));

    return await Promise.all(
      messages.map(async (msg) => {
        const prof = profileMap.get(msg.userId);
        const imageUrl = msg.imageStorageId
          ? (await ctx.storage.getUrl(msg.imageStorageId)) ?? undefined
          : undefined;
        const audioUrl = msg.audioStorageId
          ? (await ctx.storage.getUrl(msg.audioStorageId)) ?? undefined
          : undefined;
        return {
          ...toMessage(msg),
          imageUrl,
          audioUrl,
          userName: prof?.name ?? "User",
          userRole: prof?.role ?? "LEARNER",
          userAvatar: prof?.avatarUrl,
        };
      }),
    );
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

export const createRoom = mutation({
  args: {
    sessionToken: v.string(),
    name: v.string(),
    slug: v.string(),
    description: v.string(),
    iconColor: v.string(),
  },
  returns: v.id("chatRooms"),
  handler: async (ctx, { sessionToken, ...args }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const name = args.name.trim().slice(0, 60);
    const slug = args.slug.trim().toLowerCase().slice(0, 100);
    if (!name) throw new ConvexError("Give the room a name.");
    if (!/^[a-z0-9-]+$/.test(slug)) throw new ConvexError("That room link is not valid.");
    const iconColor = /^#[0-9a-fA-F]{6}$/.test(args.iconColor) ? args.iconColor : "#7C3AED";

    const existing = await ctx.db
      .query("chatRooms")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (existing) return existing._id;

    return await ctx.db.insert("chatRooms", {
      name,
      slug,
      description: args.description.trim().slice(0, 300),
      iconColor,
      createdBy: viewer.userId,
      isActive: true,
    });
  },
});

export const sendMessage = mutation({
  args: {
    sessionToken: v.string(),
    roomId: v.id("chatRooms"),
    content: v.string(),
    imageStorageId: v.optional(v.id("_storage")),
    audioStorageId: v.optional(v.id("_storage")),
    audioDuration: v.optional(v.number()),
  },
  returns: v.id("communityMessages"),
  handler: async (ctx, { sessionToken, roomId, ...message }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const room = await ctx.db.get(roomId);
    if (!room || !room.isActive) throw new ConvexError(NOT_FOUND);
    const membership = await ctx.db
      .query("roomMemberships")
      .withIndex("by_roomId_userId", (q) => q.eq("roomId", roomId).eq("userId", viewer.userId))
      .unique();
    if (!membership) throw new ConvexError("Join the room to send messages.");

    const content = message.content.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!content && !message.imageStorageId && !message.audioStorageId) {
      throw new ConvexError("Message is empty");
    }
    return await ctx.db.insert("communityMessages", {
      roomId,
      userId: viewer.userId,
      content,
      imageStorageId: message.imageStorageId,
      audioStorageId: message.audioStorageId,
      audioDuration: message.audioDuration,
      isPinned: false,
    });
  },
});

/** Moderators and admins pin or unpin messages. */
export const pinMessage = mutation({
  args: { sessionToken: v.string(), messageId: v.id("communityMessages"), isPinned: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { sessionToken, messageId, isPinned }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    if (!isStaff(viewer.profile)) throw new ConvexError(NOT_ALLOWED);
    if (!(await ctx.db.get(messageId))) throw new ConvexError(NOT_FOUND);
    await ctx.db.patch(messageId, { isPinned });
    return null;
  },
});

/** Moderators and admins delete any message; everyone else only their own. */
export const deleteMessage = mutation({
  args: { sessionToken: v.string(), messageId: v.id("communityMessages") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, messageId }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const message = await ctx.db.get(messageId);
    if (!message) return null;
    if (message.userId !== viewer.userId && !isStaff(viewer.profile)) throw new ConvexError(NOT_ALLOWED);
    await ctx.db.delete(messageId);
    return null;
  },
});

export const joinRoom = mutation({
  args: { sessionToken: v.string(), roomId: v.id("chatRooms") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, roomId }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const room = await ctx.db.get(roomId);
    if (!room || !room.isActive) throw new ConvexError(NOT_FOUND);
    const existing = await ctx.db
      .query("roomMemberships")
      .withIndex("by_roomId_userId", (q) => q.eq("roomId", roomId).eq("userId", viewer.userId))
      .unique();
    if (!existing) await ctx.db.insert("roomMemberships", { roomId, userId: viewer.userId });
    return null;
  },
});

export const leaveRoom = mutation({
  args: { sessionToken: v.string(), roomId: v.id("chatRooms") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, roomId }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const membership = await ctx.db
      .query("roomMemberships")
      .withIndex("by_roomId_userId", (q) => q.eq("roomId", roomId).eq("userId", viewer.userId))
      .unique();
    if (membership) await ctx.db.delete(membership._id);
    return null;
  },
});

export const generateUploadUrl = mutation({
  args: { sessionToken: v.string() },
  returns: v.string(),
  handler: async (ctx, { sessionToken }) => {
    await requireViewer(ctx, sessionToken);
    return await ctx.storage.generateUploadUrl();
  },
});

// Older clients call this name; it behaves exactly like generateUploadUrl.
export const generateImageUploadUrl = mutation({
  args: { sessionToken: v.string() },
  returns: v.string(),
  handler: async (ctx, { sessionToken }) => {
    await requireViewer(ctx, sessionToken);
    return await ctx.storage.generateUploadUrl();
  },
});
