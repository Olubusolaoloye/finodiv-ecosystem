import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { getProfile, withAvatarUrl } from "./lib/profileHelpers";
import {
  NOT_ALLOWED,
  NOT_FOUND,
  canManage,
  getViewer,
  isHttpUrl,
  requireManagedCourse,
  requireViewer,
} from "./lib/auth";
import type { Viewer } from "./lib/auth";

const statusValidator = v.union(
  v.literal("SUBMITTED"),
  v.literal("GRADED"),
  v.literal("RETURNED"),
);

const submissionFields = v.object({
  _id: v.id("submissions"),
  _creationTime: v.number(),
  assignmentId: v.id("assignments"),
  courseId: v.id("courses"),
  userId: v.string(),
  content: v.string(),
  fileUrl: v.optional(v.string()),
  grade: v.optional(v.number()),
  feedback: v.optional(v.string()),
  gradedAt: v.optional(v.number()),
  status: statusValidator,
});

/** The course, when the viewer teaches it or is an admin; otherwise null. */
async function managedCourse(ctx: QueryCtx, viewer: Viewer | null, courseId: Id<"courses">) {
  if (!viewer) return null;
  const course = await ctx.db.get(courseId);
  return course && canManage(viewer, course) ? course : null;
}

// ── Queries ───────────────────────────────────────────────────────────────────

/** Every submission on a course, for its teachers. */
export const listByCourse = query({
  args: { sessionToken: v.string(), courseId: v.id("courses") },
  returns: v.array(submissionFields),
  handler: async (ctx, { sessionToken, courseId }) => {
    if (!(await managedCourse(ctx, await getViewer(ctx, sessionToken), courseId))) return [];
    return await ctx.db
      .query("submissions")
      .withIndex("by_courseId", (q) => q.eq("courseId", courseId))
      .take(2000);
  },
});

/** Submissions waiting for a grade, for the course's teachers. */
export const listPendingByCourse = query({
  args: { sessionToken: v.string(), courseId: v.id("courses") },
  returns: v.array(submissionFields),
  handler: async (ctx, { sessionToken, courseId }) => {
    if (!(await managedCourse(ctx, await getViewer(ctx, sessionToken), courseId))) return [];
    return await ctx.db
      .query("submissions")
      .withIndex("by_courseId_status", (q) => q.eq("courseId", courseId).eq("status", "SUBMITTED"))
      .take(1000);
  },
});

/** The signed-in learner's own submissions, grades and feedback. */
export const listByUser = query({
  args: { sessionToken: v.string() },
  returns: v.array(submissionFields),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return [];
    return await ctx.db
      .query("submissions")
      .withIndex("by_userId", (q) => q.eq("userId", viewer.userId))
      .take(500);
  },
});

/** A course's assignment briefs. Public, like the rest of the course outline. */
export const listAssignmentsByCourse = query({
  args: { courseId: v.id("courses") },
  returns: v.array(
    v.object({
      _id: v.id("assignments"),
      _creationTime: v.number(),
      courseId: v.id("courses"),
      title: v.string(),
      description: v.string(),
      dueDate: v.optional(v.number()),
      maxGrade: v.number(),
      createdBy: v.string(),
    }),
  ),
  handler: async (ctx, { courseId }) => {
    return await ctx.db
      .query("assignments")
      .withIndex("by_courseId", (q) => q.eq("courseId", courseId))
      .take(200);
  },
});

/** The signed-in educator's courses with assignment and to-grade counts. */
export const instructorCourses = query({
  args: { sessionToken: v.string() },
  returns: v.array(
    v.object({
      _id: v.id("courses"),
      title: v.string(),
      category: v.string(),
      isPublished: v.boolean(),
      enrolledCount: v.number(),
      rating: v.optional(v.number()),
      review: v.optional(v.union(v.literal("pending"), v.literal("changes_requested"))),
      reviewNote: v.optional(v.string()),
      lessonCount: v.number(),
      assignmentCount: v.number(),
      pendingCount: v.number(),
    }),
  ),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return [];
    const courses = await ctx.db
      .query("courses")
      .withIndex("by_instructorId", (q) => q.eq("instructorId", viewer.userId))
      .take(100);
    return await Promise.all(
      courses.map(async (c) => {
        const [assignments, pending, lessons] = await Promise.all([
          ctx.db.query("assignments").withIndex("by_courseId", (q) => q.eq("courseId", c._id)).take(200),
          ctx.db
            .query("submissions")
            .withIndex("by_courseId_status", (q) => q.eq("courseId", c._id).eq("status", "SUBMITTED"))
            .take(1000),
          ctx.db.query("lessons").withIndex("by_courseId", (q) => q.eq("courseId", c._id)).take(500),
        ]);
        return {
          _id: c._id,
          title: c.title,
          category: c.category,
          isPublished: c.isPublished,
          enrolledCount: c.enrolledCount,
          rating: c.rating,
          review: c.review,
          reviewNote: c.reviewNote,
          lessonCount: lessons.length,
          assignmentCount: assignments.length,
          pendingCount: pending.length,
        };
      }),
    );
  },
});

/** Assignments, learners and submissions for one course. Null unless the viewer teaches it. */
export const courseGradebook = query({
  args: { sessionToken: v.string(), courseId: v.id("courses") },
  returns: v.union(
    v.null(),
    v.object({
      courseTitle: v.string(),
      students: v.array(
        v.object({
          userId: v.string(),
          name: v.string(),
          email: v.string(),
          avatarUrl: v.optional(v.string()),
        }),
      ),
      assignments: v.array(
        v.object({
          _id: v.id("assignments"),
          title: v.string(),
          description: v.string(),
          dueDate: v.optional(v.number()),
          maxGrade: v.number(),
          submissions: v.array(
            v.object({
              _id: v.id("submissions"),
              _creationTime: v.number(),
              userId: v.string(),
              studentName: v.string(),
              studentEmail: v.string(),
              studentAvatar: v.optional(v.string()),
              content: v.string(),
              fileUrl: v.optional(v.string()),
              grade: v.optional(v.number()),
              feedback: v.optional(v.string()),
              status: statusValidator,
            }),
          ),
        }),
      ),
    }),
  ),
  handler: async (ctx, { sessionToken, courseId }) => {
    const course = await managedCourse(ctx, await getViewer(ctx, sessionToken), courseId);
    if (!course) return null;

    const assignments = await ctx.db
      .query("assignments")
      .withIndex("by_courseId", (q) => q.eq("courseId", courseId))
      .take(200);

    const studentCache = new Map<string, { name: string; email: string; avatarUrl?: string }>();
    const student = async (userId: string) => {
      const cached = studentCache.get(userId);
      if (cached) return cached;
      const profile = await getProfile(ctx, userId);
      const resolved = profile ? await withAvatarUrl(ctx, profile) : null;
      const info = {
        name: resolved?.name ?? "Student",
        email: resolved?.email ?? "",
        avatarUrl: resolved?.avatarUrl,
      };
      studentCache.set(userId, info);
      return info;
    };

    const enrollments = await ctx.db
      .query("enrollments")
      .withIndex("by_courseId", (q) => q.eq("courseId", courseId))
      .take(1000);

    const assignmentRows = await Promise.all(
      assignments.map(async (a) => {
        const subs = await ctx.db
          .query("submissions")
          .withIndex("by_assignmentId", (q) => q.eq("assignmentId", a._id))
          .take(1000);
        return {
          _id: a._id,
          title: a.title,
          description: a.description,
          dueDate: a.dueDate,
          maxGrade: a.maxGrade,
          submissions: await Promise.all(
            subs.map(async (s) => {
              const info = await student(s.userId);
              return {
                _id: s._id,
                _creationTime: s._creationTime,
                userId: s.userId,
                studentName: info.name,
                studentEmail: info.email,
                studentAvatar: info.avatarUrl,
                content: s.content,
                fileUrl: s.fileUrl,
                grade: s.grade,
                feedback: s.feedback,
                status: s.status,
              };
            }),
          ),
        };
      }),
    );

    const studentIds = new Set<string>(enrollments.map((e) => e.userId));
    assignmentRows.forEach((a) => a.submissions.forEach((s) => studentIds.add(s.userId)));
    const students = await Promise.all(
      [...studentIds].map(async (userId) => ({ userId, ...(await student(userId)) })),
    );
    students.sort((a, b) => a.name.localeCompare(b.name));

    return { courseTitle: course.title, students, assignments: assignmentRows };
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

export const createAssignment = mutation({
  args: {
    sessionToken: v.string(),
    courseId: v.id("courses"),
    title: v.string(),
    description: v.string(),
    dueDate: v.optional(v.number()),
    maxGrade: v.number(),
  },
  returns: v.id("assignments"),
  handler: async (ctx, { sessionToken, ...args }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    await requireManagedCourse(ctx, viewer, args.courseId);
    const title = args.title.trim().slice(0, 160);
    if (!title) throw new ConvexError("Assignment title is required");
    if (!Number.isFinite(args.maxGrade) || args.maxGrade < 1 || args.maxGrade > 1000) {
      throw new ConvexError("Max grade must be between 1 and 1000");
    }
    return await ctx.db.insert("assignments", {
      courseId: args.courseId,
      title,
      description: args.description.trim().slice(0, 5000),
      dueDate: args.dueDate,
      maxGrade: args.maxGrade,
      createdBy: viewer.userId,
    });
  },
});

/** An enrolled learner hands in (or updates) their work, until it is graded. */
export const submit = mutation({
  args: {
    sessionToken: v.string(),
    assignmentId: v.id("assignments"),
    courseId: v.id("courses"),
    content: v.string(),
    fileUrl: v.optional(v.string()),
  },
  returns: v.id("submissions"),
  handler: async (ctx, { sessionToken, assignmentId, courseId, fileUrl, ...args }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const userId = viewer.userId;
    const assignment = await ctx.db.get(assignmentId);
    if (!assignment || assignment.courseId !== courseId) throw new ConvexError("Assignment not found");
    const enrollment = await ctx.db
      .query("enrollments")
      .withIndex("by_userId_courseId", (q) => q.eq("userId", userId).eq("courseId", courseId))
      .unique();
    if (!enrollment) throw new ConvexError("Enrol on the course before handing in work.");

    const content = args.content.trim().slice(0, 10000);
    if (!content) throw new ConvexError("Submission is empty");
    const link = fileUrl?.trim() || undefined;
    if (link && !isHttpUrl(link)) throw new ConvexError("Attachment links must start with http:// or https://");

    const existing = await ctx.db
      .query("submissions")
      .withIndex("by_assignmentId_userId", (q) => q.eq("assignmentId", assignmentId).eq("userId", userId))
      .unique();
    if (existing) {
      if (existing.status === "GRADED") throw new ConvexError("This submission has already been graded");
      await ctx.db.patch(existing._id, { content, fileUrl: link, status: "SUBMITTED" });
      return existing._id;
    }
    return await ctx.db.insert("submissions", {
      assignmentId,
      courseId,
      userId,
      content,
      fileUrl: link,
      status: "SUBMITTED",
    });
  },
});

export const grade = mutation({
  args: {
    sessionToken: v.string(),
    submissionId: v.id("submissions"),
    grade: v.number(),
    feedback: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { sessionToken, submissionId, grade, feedback }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const submission = await ctx.db.get(submissionId);
    if (!submission) throw new ConvexError("Submission not found");
    await requireManagedCourse(ctx, viewer, submission.courseId);
    const assignment = await ctx.db.get(submission.assignmentId);
    const max = assignment?.maxGrade ?? 100;
    if (!Number.isFinite(grade) || grade < 0 || grade > max) {
      throw new ConvexError(`Grade must be between 0 and ${max}`);
    }
    await ctx.db.patch(submissionId, {
      grade,
      feedback: feedback?.trim().slice(0, 5000),
      status: "GRADED",
      gradedAt: Date.now(),
    });
    return null;
  },
});

/** A teacher sends work back so the learner can change it and hand it in again. */
export const returnToStudent = mutation({
  args: { sessionToken: v.string(), submissionId: v.id("submissions") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, submissionId }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const submission = await ctx.db.get(submissionId);
    if (!submission) throw new ConvexError(NOT_FOUND);
    const course = await ctx.db.get(submission.courseId);
    if (!course || !canManage(viewer, course)) throw new ConvexError(NOT_ALLOWED);
    await ctx.db.patch(submissionId, { status: "RETURNED" });
    return null;
  },
});
