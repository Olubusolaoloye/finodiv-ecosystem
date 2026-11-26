import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import {
  canManage,
  clean,
  getViewer,
  isHttpUrl,
  requireManagedCourse,
  requireRole,
  requireViewer,
} from "./lib/auth";

const level = v.union(
  v.literal("Beginner"),
  v.literal("Intermediate"),
  v.literal("Advanced"),
);

const courseFields = {
  _id: v.id("courses"),
  _creationTime: v.number(),
  title: v.string(),
  description: v.string(),
  instructorId: v.string(),
  instructorName: v.string(),
  price: v.number(),
  category: v.string(),
  level,
  duration: v.string(),
  imageUrl: v.optional(v.string()),
  isPublished: v.boolean(),
  enrolledCount: v.number(),
  rating: v.optional(v.number()),
  niche: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
};

const lessonFields = {
  _id: v.id("lessons"),
  _creationTime: v.number(),
  courseId: v.id("courses"),
  title: v.string(),
  content: v.optional(v.string()),
  videoUrl: v.optional(v.string()),
  durationMinutes: v.optional(v.number()),
  orderIndex: v.number(),
  xpReward: v.number(),
};

function validPrice(price: number) {
  if (!Number.isFinite(price) || price < 0 || price > 100000) {
    throw new ConvexError("Enter a price between 0 and 100,000 US dollars.");
  }
  return price;
}

function validImage(url: string | undefined) {
  const value = url?.trim();
  if (!value) return undefined;
  if (!/^https:\/\//i.test(value)) throw new ConvexError("The cover image must be an https:// link.");
  return value.slice(0, 500);
}

async function lessonsFor(ctx: QueryCtx, courseId: Id<"courses">) {
  return await ctx.db
    .query("lessons")
    .withIndex("by_courseId_order", (q) => q.eq("courseId", courseId))
    .take(500);
}

// ── Queries ───────────────────────────────────────────────────────────────────

export const listPublished = query({
  args: {
    category: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  returns: v.array(v.object(courseFields)),
  handler: async (ctx, { category, limit }) => {
    const take = Math.min(limit ?? 50, 200);
    if (category) {
      return await ctx.db
        .query("courses")
        .withIndex("by_isPublished_category", (q) =>
          q.eq("isPublished", true).eq("category", category),
        )
        .take(take);
    }
    return await ctx.db
      .query("courses")
      .withIndex("by_isPublished", (q) => q.eq("isPublished", true))
      .take(take);
  },
});

/** A published course, or a draft when the caller teaches it or is an admin. */
export const getById = query({
  args: { id: v.id("courses"), sessionToken: v.optional(v.string()) },
  returns: v.union(v.null(), v.object(courseFields)),
  handler: async (ctx, { id, sessionToken }) => {
    const course = await ctx.db.get(id);
    if (!course) return null;
    if (course.isPublished) return course;
    const viewer = await getViewer(ctx, sessionToken);
    return viewer && canManage(viewer, course) ? course : null;
  },
});

/** The lesson outline anyone may see: titles and lengths, without the lesson material. */
export const getLessons = query({
  args: { courseId: v.id("courses") },
  returns: v.array(
    v.object({
      _id: v.id("lessons"),
      _creationTime: v.number(),
      courseId: v.id("courses"),
      title: v.string(),
      durationMinutes: v.optional(v.number()),
      orderIndex: v.number(),
      xpReward: v.number(),
    }),
  ),
  handler: async (ctx, { courseId }) => {
    const lessons = await lessonsFor(ctx, courseId);
    return lessons.map((l) => ({
      _id: l._id,
      _creationTime: l._creationTime,
      courseId: l.courseId,
      title: l.title,
      durationMinutes: l.durationMinutes,
      orderIndex: l.orderIndex,
      xpReward: l.xpReward,
    }));
  },
});

/** Full lessons, including notes and video links, for enrolled learners and the course's teachers. */
export const getLessonContent = query({
  args: { sessionToken: v.string(), courseId: v.id("courses") },
  returns: v.array(v.object(lessonFields)),
  handler: async (ctx, { sessionToken, courseId }) => {
    const viewer = await getViewer(ctx, sessionToken);
    const course = await ctx.db.get(courseId);
    if (!viewer || !course) return [];
    if (!canManage(viewer, course)) {
      const enrollment = await ctx.db
        .query("enrollments")
        .withIndex("by_userId_courseId", (q) => q.eq("userId", viewer.userId).eq("courseId", courseId))
        .unique();
      if (!enrollment) return [];
    }
    return await lessonsFor(ctx, courseId);
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

/** Educators and admins create courses. The course starts as an unpublished draft. */
export const create = mutation({
  args: {
    sessionToken: v.string(),
    title: v.string(),
    description: v.string(),
    price: v.number(),
    category: v.string(),
    level,
    duration: v.string(),
    imageUrl: v.optional(v.string()),
    niche: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
  },
  returns: v.id("courses"),
  handler: async (ctx, { sessionToken, ...args }) => {
    const viewer = requireRole(await requireViewer(ctx, sessionToken), ["EDUCATOR", "ADMIN"]);
    const title = args.title.trim().slice(0, 120);
    if (!title) throw new ConvexError("Give the course a title.");
    return await ctx.db.insert("courses", {
      title,
      description: args.description.trim().slice(0, 5000),
      instructorId: viewer.userId,
      instructorName: viewer.profile.name,
      price: validPrice(args.price),
      category: args.category.trim().slice(0, 60) || "General",
      level: args.level,
      duration: args.duration.trim().slice(0, 40),
      imageUrl: validImage(args.imageUrl),
      niche: clean(args.niche, 60),
      tags: args.tags?.map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 12),
      isPublished: false,
      enrolledCount: 0,
    });
  },
});

export const update = mutation({
  args: {
    sessionToken: v.string(),
    id: v.id("courses"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    price: v.optional(v.number()),
    category: v.optional(v.string()),
    level: v.optional(level),
    duration: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    niche: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
  },
  returns: v.null(),
  handler: async (ctx, { sessionToken, id, ...fields }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    await requireManagedCourse(ctx, viewer, id);
    const title = fields.title?.trim().slice(0, 120);
    if (fields.title !== undefined && !title) throw new ConvexError("Give the course a title.");
    const patch = {
      title,
      description: clean(fields.description, 5000),
      price: fields.price === undefined ? undefined : validPrice(fields.price),
      category: fields.category?.trim().slice(0, 60) || undefined,
      level: fields.level,
      duration: clean(fields.duration, 40),
      imageUrl: fields.imageUrl === undefined ? undefined : validImage(fields.imageUrl),
      niche: clean(fields.niche, 60),
      tags: fields.tags?.map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 12),
    };
    await ctx.db.patch(id, Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)));
    return null;
  },
});

export const publish = mutation({
  args: { sessionToken: v.string(), id: v.id("courses") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, id }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    await requireManagedCourse(ctx, viewer, id);
    await ctx.db.patch(id, { isPublished: true });
    return null;
  },
});

export const deleteById = mutation({
  args: { sessionToken: v.string(), id: v.id("courses") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, id }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    await requireManagedCourse(ctx, viewer, id);
    await ctx.db.delete(id);
    return null;
  },
});

export const addLesson = mutation({
  args: {
    sessionToken: v.string(),
    courseId: v.id("courses"),
    title: v.string(),
    content: v.optional(v.string()),
    videoUrl: v.optional(v.string()),
    durationMinutes: v.optional(v.number()),
    orderIndex: v.number(),
    xpReward: v.number(),
  },
  returns: v.id("lessons"),
  handler: async (ctx, { sessionToken, ...args }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    await requireManagedCourse(ctx, viewer, args.courseId);
    const title = args.title.trim().slice(0, 160);
    if (!title) throw new ConvexError("Give the lesson a title.");
    const videoUrl = args.videoUrl?.trim() || undefined;
    if (videoUrl && !isHttpUrl(videoUrl)) throw new ConvexError("The video link must start with http:// or https://");
    return await ctx.db.insert("lessons", {
      courseId: args.courseId,
      title,
      content: clean(args.content, 20000),
      videoUrl,
      durationMinutes: args.durationMinutes === undefined ? undefined : Math.max(0, Math.min(args.durationMinutes, 1000)),
      orderIndex: args.orderIndex,
      // XP is capped so a course cannot hand out unlimited points.
      xpReward: Math.max(0, Math.min(Math.round(args.xpReward), 500)),
    });
  },
});
