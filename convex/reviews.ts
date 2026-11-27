import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { getOrCreateConversation, postDirectMessage } from "./lib/conversations";
import { publicProfileSummary } from "./lib/profileHelpers";
import { NOT_FOUND, getViewer, isAdmin, requireAdmin } from "./lib/auth";

// Admins approve new courses and job posts before they go live. Decisions are
// sent to the educator or employer as a direct message, which also shows up
// in their unread count.

const pendingCourse = v.object({
  _id: v.id("courses"),
  title: v.string(),
  description: v.string(),
  category: v.string(),
  level: v.string(),
  price: v.number(),
  imageUrl: v.optional(v.string()),
  instructorId: v.string(),
  instructorName: v.string(),
  submittedAt: v.optional(v.number()),
  lessons: v.array(v.object({ title: v.string(), durationMinutes: v.optional(v.number()), hasVideo: v.boolean(), hasNotes: v.boolean() })),
  assignments: v.array(v.object({ title: v.string(), maxGrade: v.number() })),
});

const pendingJob = v.object({
  _id: v.id("jobs"),
  _creationTime: v.number(),
  title: v.string(),
  company: v.string(),
  location: v.string(),
  type: v.string(),
  salaryRange: v.optional(v.string()),
  description: v.string(),
  skills: v.array(v.string()),
  deadline: v.optional(v.number()),
  postedBy: v.optional(v.string()),
  employerName: v.string(),
});

const cleanNote = (note: string) => {
  const value = note.trim().slice(0, 1000);
  if (!value) throw new ConvexError("Write a short note so they know what to change.");
  return value;
};

async function notify(ctx: MutationCtx, fromUserId: string, toUserId: string | undefined, content: string) {
  if (!toUserId || toUserId === fromUserId) return;
  const conversationId = await getOrCreateConversation(ctx, fromUserId, toUserId);
  await postDirectMessage(ctx, conversationId, fromUserId, { content });
}

// ── Queries ───────────────────────────────────────────────────────────────────

/** Everything waiting for an admin. Non-admins get empty lists. */
export const queue = query({
  args: { sessionToken: v.string() },
  returns: v.object({ courses: v.array(pendingCourse), jobs: v.array(pendingJob) }),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer || !isAdmin(viewer.profile)) return { courses: [], jobs: [] };

    const [courseRows, jobRows] = await Promise.all([
      ctx.db.query("courses").withIndex("by_review", (q) => q.eq("review", "pending")).take(100),
      ctx.db.query("jobs").withIndex("by_review", (q) => q.eq("review", "pending")).take(100),
    ]);

    const courses = await Promise.all(
      courseRows.map(async (c) => {
        const [lessons, assignments] = await Promise.all([
          ctx.db.query("lessons").withIndex("by_courseId_order", (q) => q.eq("courseId", c._id)).take(200),
          ctx.db.query("assignments").withIndex("by_courseId", (q) => q.eq("courseId", c._id)).take(50),
        ]);
        return {
          _id: c._id,
          title: c.title,
          description: c.description,
          category: c.category,
          level: c.level,
          price: c.price,
          imageUrl: c.imageUrl,
          instructorId: c.instructorId,
          instructorName: c.instructorName,
          submittedAt: c.submittedAt,
          lessons: lessons.map((l) => ({
            title: l.title,
            durationMinutes: l.durationMinutes,
            hasVideo: !!l.videoUrl,
            hasNotes: !!l.content,
          })),
          assignments: assignments.map((a) => ({ title: a.title, maxGrade: a.maxGrade })),
        };
      }),
    );

    const jobs = await Promise.all(
      jobRows.map(async (j) => ({
        _id: j._id,
        _creationTime: j._creationTime,
        title: j.title,
        company: j.company,
        location: j.location,
        type: j.type,
        salaryRange: j.salaryRange,
        description: j.description,
        skills: j.skills,
        deadline: j.deadline,
        postedBy: j.postedBy,
        employerName: j.postedBy ? (await publicProfileSummary(ctx, j.postedBy)).name : "Unknown",
      })),
    );

    courses.sort((a, b) => (a.submittedAt ?? 0) - (b.submittedAt ?? 0));
    jobs.sort((a, b) => a._creationTime - b._creationTime);
    return { courses, jobs };
  },
});

/** How many items are waiting, for the admin's sidebar and overview. */
export const pendingCount = query({
  args: { sessionToken: v.string() },
  returns: v.number(),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer || !isAdmin(viewer.profile)) return 0;
    const [courses, jobs] = await Promise.all([
      ctx.db.query("courses").withIndex("by_review", (q) => q.eq("review", "pending")).take(100),
      ctx.db.query("jobs").withIndex("by_review", (q) => q.eq("review", "pending")).take(100),
    ]);
    return courses.length + jobs.length;
  },
});

// ── Decisions ────────────────────────────────────────────────────────────────

export const approveCourse = mutation({
  args: { sessionToken: v.string(), courseId: v.id("courses") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, courseId }) => {
    const admin = await requireAdmin(ctx, sessionToken);
    const course = await ctx.db.get(courseId);
    if (!course) throw new ConvexError(NOT_FOUND);
    if (course.review !== "pending") throw new ConvexError("This course is not waiting for review any more.");
    await ctx.db.patch(courseId, { isPublished: true, review: undefined, reviewNote: undefined });
    await notify(ctx, admin.userId, course.instructorId,
      `Your course "${course.title}" was approved and is now live in the FINODIV catalog.`);
    return null;
  },
});

export const requestCourseChanges = mutation({
  args: { sessionToken: v.string(), courseId: v.id("courses"), note: v.string() },
  returns: v.null(),
  handler: async (ctx, { sessionToken, courseId, note }) => {
    const admin = await requireAdmin(ctx, sessionToken);
    const reviewNote = cleanNote(note);
    const course = await ctx.db.get(courseId);
    if (!course) throw new ConvexError(NOT_FOUND);
    if (course.review !== "pending") throw new ConvexError("This course is not waiting for review any more.");
    await ctx.db.patch(courseId, { review: "changes_requested", reviewNote });
    await notify(ctx, admin.userId, course.instructorId,
      `Your course "${course.title}" needs changes before it can go live:\n\n${reviewNote}\n\nEdit it from your Teaching page, then send it for review again.`);
    return null;
  },
});

export const approveJob = mutation({
  args: { sessionToken: v.string(), jobId: v.id("jobs") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, jobId }) => {
    const admin = await requireAdmin(ctx, sessionToken);
    const job = await ctx.db.get(jobId);
    if (!job) throw new ConvexError(NOT_FOUND);
    if (job.review !== "pending") throw new ConvexError("This job is not waiting for review any more.");
    await ctx.db.patch(jobId, { isActive: true, review: undefined, reviewNote: undefined });
    await notify(ctx, admin.userId, job.postedBy,
      `Your job post "${job.title}" was approved and is now on the FINODIV jobs board.`);
    return null;
  },
});

export const declineJob = mutation({
  args: { sessionToken: v.string(), jobId: v.id("jobs"), note: v.string() },
  returns: v.null(),
  handler: async (ctx, { sessionToken, jobId, note }) => {
    const admin = await requireAdmin(ctx, sessionToken);
    const reviewNote = cleanNote(note);
    const job = await ctx.db.get(jobId);
    if (!job) throw new ConvexError(NOT_FOUND);
    if (job.review !== "pending") throw new ConvexError("This job is not waiting for review any more.");
    await ctx.db.patch(jobId, { isActive: false, review: "declined", reviewNote });
    await notify(ctx, admin.userId, job.postedBy,
      `Your job post "${job.title}" was not approved:\n\n${reviewNote}\n\nYou can post a corrected version from the Jobs page.`);
    return null;
  },
});
