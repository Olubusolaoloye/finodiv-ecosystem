import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import {
  NOT_FOUND,
  canManage,
  clean,
  getViewer,
  isAdmin,
  isHttpUrl,
  requireAdmin,
  requireManagedCourse,
  requireRole,
  requireViewer,
} from "./lib/auth";
import type { Viewer } from "./lib/auth";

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
  review: v.optional(v.union(v.literal("pending"), v.literal("changes_requested"))),
  reviewNote: v.optional(v.string()),
  submittedAt: v.optional(v.number()),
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

const lessonInput = {
  title: v.string(),
  content: v.optional(v.string()),
  videoUrl: v.optional(v.string()),
  durationMinutes: v.optional(v.number()),
  xpReward: v.number(),
};

type LessonInput = {
  title: string;
  content?: string;
  videoUrl?: string;
  durationMinutes?: number;
  xpReward: number;
};

function cleanLesson(lesson: LessonInput) {
  const title = lesson.title.trim().slice(0, 160);
  if (!title) throw new ConvexError("Give every lesson a title.");
  const videoUrl = lesson.videoUrl?.trim() || undefined;
  if (videoUrl && !isHttpUrl(videoUrl)) throw new ConvexError("Video links must start with http:// or https://");
  return {
    title,
    content: clean(lesson.content, 20000) || undefined,
    videoUrl,
    durationMinutes: lesson.durationMinutes === undefined ? undefined : Math.max(0, Math.min(lesson.durationMinutes, 1000)),
    // XP is capped so a course cannot hand out unlimited points.
    xpReward: Math.max(0, Math.min(Math.round(lesson.xpReward), 500)),
  };
}

/**
 * Loads a course the caller may change. Admins can change any course. Its
 * teacher can change it only while it is a draft or has changes requested:
 * not while an admin is reviewing it, and not once it is live.
 */
async function requireEditableCourse(ctx: MutationCtx, viewer: Viewer, courseId: Id<"courses">) {
  const course = await requireManagedCourse(ctx, viewer, courseId);
  if (isAdmin(viewer.profile)) return course;
  if (course.isPublished) {
    throw new ConvexError("This course is live, so only an admin can change it. Email the FINODIV team with the change you need.");
  }
  if (course.review === "pending") {
    throw new ConvexError("This course is waiting for review. Withdraw it from review to make changes.");
  }
  return course;
}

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
    await requireEditableCourse(ctx, viewer, id);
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

/** Sends a draft to the admins. Admins' own courses skip the queue and go live straight away. */
export const submitForReview = mutation({
  args: { sessionToken: v.string(), id: v.id("courses") },
  returns: v.union(v.literal("pending"), v.literal("published")),
  handler: async (ctx, { sessionToken, id }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const course = await requireEditableCourse(ctx, viewer, id);
    if (course.isPublished) return "published";
    if (course.description.trim().length < 30) throw new ConvexError("Describe the course in at least 30 characters before sending it for review.");
    const firstLesson = await ctx.db
      .query("lessons")
      .withIndex("by_courseId", (q) => q.eq("courseId", id))
      .first();
    if (!firstLesson) throw new ConvexError("Add at least one lesson before sending the course for review.");

    if (isAdmin(viewer.profile)) {
      await ctx.db.patch(id, { isPublished: true, review: undefined, reviewNote: undefined });
      return "published";
    }
    await ctx.db.patch(id, { review: "pending", reviewNote: undefined, submittedAt: Date.now() });
    return "pending";
  },
});

/** Takes a course out of the review queue so its teacher can change it. */
export const withdrawFromReview = mutation({
  args: { sessionToken: v.string(), id: v.id("courses") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, id }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const course = await requireManagedCourse(ctx, viewer, id);
    if (course.review === "pending") await ctx.db.patch(id, { review: undefined, submittedAt: undefined });
    return null;
  },
});

/** Admins publish directly. Everyone else goes through submitForReview. */
export const publish = mutation({
  args: { sessionToken: v.string(), id: v.id("courses") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, id }) => {
    await requireAdmin(ctx, sessionToken);
    if (!(await ctx.db.get(id))) throw new ConvexError(NOT_FOUND);
    await ctx.db.patch(id, { isPublished: true, review: undefined, reviewNote: undefined });
    return null;
  },
});

/** Teachers delete their own unpublished courses; admins can delete any course. */
export const deleteById = mutation({
  args: { sessionToken: v.string(), id: v.id("courses") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, id }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const course = await requireManagedCourse(ctx, viewer, id);
    if (course.isPublished && !isAdmin(viewer.profile)) {
      throw new ConvexError("This course is live, so only an admin can delete it.");
    }
    await ctx.db.delete(id);
    return null;
  },
});

export const addLesson = mutation({
  args: {
    sessionToken: v.string(),
    courseId: v.id("courses"),
    orderIndex: v.number(),
    ...lessonInput,
  },
  returns: v.id("lessons"),
  handler: async (ctx, { sessionToken, courseId, orderIndex, ...lesson }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    await requireEditableCourse(ctx, viewer, courseId);
    return await ctx.db.insert("lessons", { courseId, orderIndex, ...cleanLesson(lesson) });
  },
});

/** Replaces a course's whole lesson list, in order. Only for courses that are not live. */
export const replaceLessons = mutation({
  args: {
    sessionToken: v.string(),
    courseId: v.id("courses"),
    lessons: v.array(v.object(lessonInput)),
  },
  returns: v.null(),
  handler: async (ctx, { sessionToken, courseId, lessons }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const course = await requireEditableCourse(ctx, viewer, courseId);
    // Live courses keep their lesson ids, because learners' progress points at them.
    if (course.isPublished) throw new ConvexError("Lessons on a live course cannot be replaced.");
    if (lessons.length > 200) throw new ConvexError("A course can have at most 200 lessons.");
    const cleaned = lessons.map(cleanLesson);
    for (const existing of await lessonsFor(ctx, courseId)) await ctx.db.delete(existing._id);
    for (const [orderIndex, lesson] of cleaned.entries()) {
      await ctx.db.insert("lessons", { courseId, orderIndex, ...lesson });
    }
    return null;
  },
});
