import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { requireAdmin } from "./lib/auth";

const settingsFields = {
  _id: v.id("systemSettings"),
  _creationTime: v.number(),
  key: v.literal("global"),
  maintenanceMode: v.boolean(),
  allowSignups: v.boolean(),
  allowLogins: v.boolean(),
  siteName: v.string(),
  supportEmail: v.string(),
  announcement: v.optional(v.string()),
};

const patchArgs = {
  maintenanceMode: v.optional(v.boolean()),
  allowSignups: v.optional(v.boolean()),
  allowLogins: v.optional(v.boolean()),
  siteName: v.optional(v.string()),
  supportEmail: v.optional(v.string()),
  announcement: v.optional(v.string()),
};

type SettingsPatch = {
  maintenanceMode?: boolean;
  allowSignups?: boolean;
  allowLogins?: boolean;
  siteName?: string;
  supportEmail?: string;
  announcement?: string;
};

async function writeSettings(ctx: MutationCtx, args: SettingsPatch) {
  const existing = await ctx.db
    .query("systemSettings")
    .withIndex("by_key", (q) => q.eq("key", "global"))
    .unique();

  if (existing) {
    const patch = Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined));
    await ctx.db.patch(existing._id, patch);
  } else {
    await ctx.db.insert("systemSettings", {
      key: "global",
      maintenanceMode: args.maintenanceMode ?? false,
      allowSignups: args.allowSignups ?? true,
      allowLogins: args.allowLogins ?? true,
      siteName: args.siteName ?? "FINODIV",
      supportEmail: args.supportEmail ?? "devolufinodiv@gmail.com",
      announcement: args.announcement,
    });
  }
}

export const get = query({
  args: {},
  returns: v.union(v.null(), v.object(settingsFields)),
  handler: async (ctx) => {
    return await ctx.db
      .query("systemSettings")
      .withIndex("by_key", (q) => q.eq("key", "global"))
      .unique();
  },
});

/** Admins change platform-wide switches and details. */
export const update = mutation({
  args: { sessionToken: v.string(), ...patchArgs },
  returns: v.null(),
  handler: async (ctx, { sessionToken, ...args }) => {
    await requireAdmin(ctx, sessionToken);
    const siteName = args.siteName?.trim().slice(0, 60);
    if (args.siteName !== undefined && !siteName) throw new ConvexError("The platform needs a name.");
    const supportEmail = args.supportEmail?.trim().toLowerCase().slice(0, 254);
    if (supportEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) {
      throw new ConvexError("Enter a valid support email.");
    }
    await writeSettings(ctx, {
      ...args,
      siteName,
      supportEmail,
      announcement: args.announcement?.trim().slice(0, 240),
    });
    return null;
  },
});

export const upsert = internalMutation({
  args: patchArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    await writeSettings(ctx, args);
    return null;
  },
});
