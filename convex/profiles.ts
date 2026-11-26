import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import schema from "./schema";
import { getProfile, withAvatarUrl } from "./lib/profileHelpers";
import { clean, getViewer, isAdmin, requireAdmin, requireViewer } from "./lib/auth";

const profileDoc = schema.doc("profiles");

// What anyone may see about a person. Email, wallet and account status stay private.
const publicProfile = v.object({
  _id: v.id("profiles"),
  _creationTime: v.number(),
  userId: v.string(),
  name: v.string(),
  role: v.union(
    v.literal("GUEST"),
    v.literal("LEARNER"),
    v.literal("EMPLOYER"),
    v.literal("EDUCATOR"),
    v.literal("ADMIN"),
    v.literal("MOD"),
  ),
  avatarUrl: v.optional(v.string()),
  title: v.optional(v.string()),
  bio: v.optional(v.string()),
  socials: v.optional(
    v.object({
      twitter: v.optional(v.string()),
      linkedin: v.optional(v.string()),
      github: v.optional(v.string()),
      telegram: v.optional(v.string()),
      website: v.optional(v.string()),
    }),
  ),
  xp: v.number(),
  badge: v.optional(v.string()),
});

const toPublic = (p: Doc<"profiles">) => ({
  _id: p._id,
  _creationTime: p._creationTime,
  userId: p.userId,
  name: p.name,
  role: p.role,
  avatarUrl: p.avatarUrl,
  title: p.title,
  bio: p.bio,
  socials: p.socials,
  xp: p.xp,
  badge: p.badge,
});

// ── Queries ───────────────────────────────────────────────────────────────────

/** Anyone's public profile. */
export const getByUserId = query({
  args: { userId: v.string() },
  returns: v.union(v.null(), publicProfile),
  handler: async (ctx, { userId }) => {
    const profile = await getProfile(ctx, userId);
    return profile ? toPublic(await withAvatarUrl(ctx, profile)) : null;
  },
});

/** The signed-in person's own full profile, or null when the session is not valid. */
export const me = query({
  args: { sessionToken: v.string() },
  returns: v.union(v.null(), profileDoc),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    return viewer ? await withAvatarUrl(ctx, viewer.profile) : null;
  },
});

/** Public profiles of the most active people, for talent search. */
export const getLeaderboard = query({
  args: { limit: v.optional(v.number()) },
  returns: v.array(publicProfile),
  handler: async (ctx, { limit }) => {
    const rows = await ctx.db
      .query("profiles")
      .withIndex("by_xp")
      .order("desc")
      .take(Math.min(limit ?? 50, 100));
    return await Promise.all(
      rows.filter((p) => p.status === "active").map(async (p) => toPublic(await withAvatarUrl(ctx, p))),
    );
  },
});

/** Full account records, emails included. Admins only; everyone else gets an empty list. */
export const listAccounts = query({
  args: { sessionToken: v.string(), limit: v.optional(v.number()) },
  returns: v.array(profileDoc),
  handler: async (ctx, { sessionToken, limit }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer || !isAdmin(viewer.profile)) return [];
    const rows = await ctx.db
      .query("profiles")
      .withIndex("by_xp")
      .order("desc")
      .take(Math.min(limit ?? 100, 500));
    return await Promise.all(rows.map((p) => withAvatarUrl(ctx, p)));
  },
});

export const internalGetByUserId = internalQuery({
  args: { userId: v.string() },
  returns: v.union(v.null(), v.id("profiles")),
  handler: async (ctx, { userId }) => {
    const profile = await getProfile(ctx, userId);
    return profile?._id ?? null;
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

export const setWallet = mutation({
  args: { sessionToken: v.string(), walletAddress: v.string() },
  returns: v.null(),
  handler: async (ctx, { sessionToken, walletAddress }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    if (!/^0x[0-9a-fA-F]{40}$/.test(walletAddress)) {
      throw new ConvexError("That is not a valid wallet address.");
    }
    await ctx.db.patch(viewer.profile._id, { walletAddress });
    return null;
  },
});

/**
 * Admins change what someone can do. Admin roles themselves are only granted
 * or removed in the Convex dashboard, and nobody can change their own role.
 */
export const updateRole = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.string(),
    role: v.union(
      v.literal("LEARNER"),
      v.literal("EMPLOYER"),
      v.literal("EDUCATOR"),
      v.literal("MOD"),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { sessionToken, userId, role }) => {
    const admin = await requireAdmin(ctx, sessionToken);
    if (userId === admin.userId) throw new ConvexError("You cannot change your own role.");
    const profile = await getProfile(ctx, userId);
    if (!profile) throw new ConvexError("Profile not found");
    if (profile.role === "ADMIN") {
      throw new ConvexError("Admin roles can only be changed in the Convex dashboard.");
    }
    await ctx.db.patch(profile._id, { role });
    return null;
  },
});

export const addXp = internalMutation({
  args: {
    userId: v.string(),
    amount: v.number(),
    reason: v.string(),
    courseId: v.optional(v.id("courses")),
  },
  returns: v.null(),
  handler: async (ctx, { userId, amount, reason, courseId }) => {
    const profile = await getProfile(ctx, userId);
    if (!profile) return null;

    await ctx.db.patch(profile._id, { xp: profile.xp + amount });
    await ctx.db.insert("xpEvents", {
      userId,
      amount,
      reason,
      courseId,
    });
    return null;
  },
});

export const updateStatus = internalMutation({
  args: {
    userId: v.string(),
    status: v.union(
      v.literal("active"),
      v.literal("banned"),
      v.literal("suspended"),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { userId, status }) => {
    const profile = await getProfile(ctx, userId);
    if (!profile) return null;
    await ctx.db.patch(profile._id, { status });
    return null;
  },
});

export const updateProfile = mutation({
  args: {
    sessionToken: v.string(),
    name: v.string(),
    title: v.optional(v.string()),
    bio: v.optional(v.string()),
    socials: v.optional(
      v.object({
        twitter: v.optional(v.string()),
        linkedin: v.optional(v.string()),
        github: v.optional(v.string()),
        telegram: v.optional(v.string()),
        website: v.optional(v.string()),
      }),
    ),
  },
  returns: v.null(),
  handler: async (ctx, { sessionToken, name, title, bio, socials }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const trimmedName = name.trim().slice(0, 80);
    if (!trimmedName) throw new ConvexError("Name cannot be empty");
    await ctx.db.patch(viewer.profile._id, {
      name: trimmedName,
      title: clean(title, 200),
      bio: clean(bio, 1000),
      socials: socials && {
        twitter: clean(socials.twitter, 200),
        linkedin: clean(socials.linkedin, 200),
        github: clean(socials.github, 200),
        telegram: clean(socials.telegram, 200),
        website: clean(socials.website, 200),
      },
    });
    return null;
  },
});

export const generateAvatarUploadUrl = mutation({
  args: { sessionToken: v.string() },
  returns: v.string(),
  handler: async (ctx, { sessionToken }) => {
    await requireViewer(ctx, sessionToken);
    return await ctx.storage.generateUploadUrl();
  },
});

export const setAvatar = mutation({
  args: { sessionToken: v.string(), storageId: v.id("_storage") },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { sessionToken, storageId }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    // Files are never deleted here: the id comes from the client, and upload
    // URLs are anonymous, so the server cannot prove this person owns the file.
    const meta = await ctx.db.system.get(storageId);
    if (!meta) throw new ConvexError("Upload not found");
    if (!meta.contentType?.startsWith("image/")) throw new ConvexError("Avatar must be an image");
    if (meta.size > 5 * 1024 * 1024) throw new ConvexError("Avatar must be under 5 MB");
    await ctx.db.patch(viewer.profile._id, { avatarStorageId: storageId });
    return await ctx.storage.getUrl(storageId);
  },
});
