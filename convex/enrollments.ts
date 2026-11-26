import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { NOT_FOUND, canManage, getViewer, requireViewer } from "./lib/auth";

const enrollmentFields = v.object({
  _id: v.id("enrollments"),
  _creationTime: v.number(),
  userId: v.string(),
  courseId: v.id("courses"),
  progress: v.number(),
  completedLessonIds: v.array(v.string()),
  enrolledAt: v.number(),
  completedAt: v.optional(v.number()),
});

// ── Queries ───────────────────────────────────────────────────────────────────

/** Someone's enrolments and progress. Public, because profiles list the courses a person takes. */
export const getForUser = query({
  args: { userId: v.string() },
  returns: v.array(enrollmentFields),
  handler: async (ctx, { userId }) => {
    return await ctx.db
      .query("enrollments")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .take(200);
  },
});

/** Everyone enrolled on a course. Only its teachers and admins see this. */
export const getForCourse = query({
  args: { sessionToken: v.string(), courseId: v.id("courses") },
  returns: v.array(enrollmentFields),
  handler: async (ctx, { sessionToken, courseId }) => {
    const viewer = await getViewer(ctx, sessionToken);
    const course = await ctx.db.get(courseId);
    if (!viewer || !course || !canManage(viewer, course)) return [];
    return await ctx.db
      .query("enrollments")
      .withIndex("by_courseId", (q) => q.eq("courseId", courseId))
      .take(1000);
  },
});

/** The signed-in person's enrolment on one course, or null. */
export const getEnrollment = query({
  args: { sessionToken: v.string(), courseId: v.id("courses") },
  returns: v.union(v.null(), enrollmentFields),
  handler: async (ctx, { sessionToken, courseId }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return null;
    return await ctx.db
      .query("enrollments")
      .withIndex("by_userId_courseId", (q) => q.eq("userId", viewer.userId).eq("courseId", courseId))
      .unique();
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

export const enroll = mutation({
  args: { sessionToken: v.string(), courseId: v.id("courses") },
  returns: v.id("enrollments"),
  handler: async (ctx, { sessionToken, courseId }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const userId = viewer.userId;
    const existing = await ctx.db
      .query("enrollments")
      .withIndex("by_userId_courseId", (q) => q.eq("userId", userId).eq("courseId", courseId))
      .unique();
    if (existing) return existing._id;

    const course = await ctx.db.get(courseId);
    if (!course || (!course.isPublished && !canManage(viewer, course))) throw new ConvexError(NOT_FOUND);

    const id = await ctx.db.insert("enrollments", {
      userId,
      courseId,
      progress: 0,
      completedLessonIds: [],
      enrolledAt: Date.now(),
    });
    await ctx.db.patch(courseId, { enrolledCount: course.enrolledCount + 1 });
    return id;
  },
});

export const completeLesson = mutation({
  args: {
    sessionToken: v.string(),
    courseId: v.id("courses"),
    lessonId: v.id("lessons"),
  },
  returns: v.null(),
  handler: async (ctx, { sessionToken, courseId, lessonId }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const userId = viewer.userId;
    const enrollment = await ctx.db
      .query("enrollments")
      .withIndex("by_userId_courseId", (q) => q.eq("userId", userId).eq("courseId", courseId))
      .unique();
    if (!enrollment) throw new ConvexError("Enrol on the course first.");

    // The lesson must belong to this course, or XP could be farmed from other courses.
    const lesson = await ctx.db.get(lessonId);
    if (!lesson || lesson.courseId !== courseId) throw new ConvexError(NOT_FOUND);

    const lessonIdStr = lessonId as string;
    if (enrollment.completedLessonIds.includes(lessonIdStr)) return null;

    const allLessons = await ctx.db
      .query("lessons")
      .withIndex("by_courseId", (q) => q.eq("courseId", courseId))
      .take(500);

    const newCompleted = [...enrollment.completedLessonIds, lessonIdStr];
    const progress = allLessons.length > 0
      ? Math.min(100, Math.round((newCompleted.length / allLessons.length) * 100))
      : 0;

    await ctx.db.patch(enrollment._id, {
      completedLessonIds: newCompleted,
      progress,
      completedAt: progress >= 100 ? Date.now() : enrollment.completedAt,
    });

    if (lesson.xpReward > 0) {
      await ctx.runMutation(internal.profiles.addXp, {
        userId,
        amount: lesson.xpReward,
        reason: `Completed lesson: ${lesson.title}`,
        courseId,
      });
    }
    return null;
  },
});

export const internalMarkComplete = internalMutation({
  args: { enrollmentId: v.id("enrollments") },
  returns: v.null(),
  handler: async (ctx, { enrollmentId }) => {
    await ctx.db.patch(enrollmentId, {
      progress: 100,
      completedAt: Date.now(),
    });
    return null;
  },
});
