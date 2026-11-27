import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { getOrCreateConversation, postDirectMessage } from "./lib/conversations";
import { publicProfileSummary } from "./lib/profileHelpers";
import { NOT_ALLOWED, NOT_FOUND, getViewer, isAdmin, isHttpUrl, requireRole, requireViewer } from "./lib/auth";
import type { Viewer } from "./lib/auth";

const jobFields = {
  _id: v.id("jobs"),
  _creationTime: v.number(),
  title: v.string(),
  company: v.string(),
  location: v.string(),
  type: v.union(
    v.literal("remote"),
    v.literal("hybrid"),
    v.literal("onsite"),
  ),
  salaryRange: v.optional(v.string()),
  description: v.string(),
  skills: v.array(v.string()),
  isActive: v.boolean(),
  postedBy: v.optional(v.string()),
  deadline: v.optional(v.number()),
  review: v.optional(v.union(v.literal("pending"), v.literal("declined"))),
  reviewNote: v.optional(v.string()),
};

const applicationStatus = v.union(
  v.literal("pending"),
  v.literal("reviewed"),
  v.literal("accepted"),
  v.literal("rejected"),
);

const applicationFields = v.object({
  _id: v.id("jobApplications"),
  _creationTime: v.number(),
  jobId: v.id("jobs"),
  userId: v.string(),
  coverLetter: v.optional(v.string()),
  resumeUrl: v.optional(v.string()),
  status: applicationStatus,
});

const ownsJob = (viewer: Viewer, job: Doc<"jobs">) => job.postedBy === viewer.userId || isAdmin(viewer.profile);

// ── Queries ───────────────────────────────────────────────────────────────────

export const listActive = query({
  args: { limit: v.optional(v.number()) },
  returns: v.array(v.object(jobFields)),
  handler: async (ctx, { limit }) => {
    return await ctx.db
      .query("jobs")
      .withIndex("by_isActive", (q) => q.eq("isActive", true))
      .take(Math.min(limit ?? 50, 200));
  },
});

/** A job. Posts waiting for review, or declined, are only visible to their employer and admins. */
export const getById = query({
  args: { id: v.id("jobs"), sessionToken: v.optional(v.string()) },
  returns: v.union(v.null(), v.object(jobFields)),
  handler: async (ctx, { id, sessionToken }) => {
    const job = await ctx.db.get(id);
    if (!job) return null;
    if (!job.review) return job;
    const viewer = await getViewer(ctx, sessionToken);
    return viewer && ownsJob(viewer, job) ? job : null;
  },
});

/** An employer's approved jobs, open or closed. */
export const listByEmployer = query({
  args: { postedBy: v.string() },
  returns: v.array(v.object(jobFields)),
  handler: async (ctx, { postedBy }) => {
    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_postedBy", (q) => q.eq("postedBy", postedBy))
      .take(200);
    return jobs.filter((job) => !job.review);
  },
});

/** Applications for a job. Only the employer who posted it (or an admin) sees them. */
export const getApplicationsForJob = query({
  args: { sessionToken: v.string(), jobId: v.id("jobs") },
  returns: v.array(applicationFields),
  handler: async (ctx, { sessionToken, jobId }) => {
    const viewer = await getViewer(ctx, sessionToken);
    const job = await ctx.db.get(jobId);
    if (!viewer || !job || !ownsJob(viewer, job)) return [];
    return await ctx.db
      .query("jobApplications")
      .withIndex("by_jobId", (q) => q.eq("jobId", jobId))
      .take(500);
  },
});

/** The signed-in person's own applications. */
export const getApplicationsForUser = query({
  args: { sessionToken: v.string() },
  returns: v.array(applicationFields),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return [];
    return await ctx.db
      .query("jobApplications")
      .withIndex("by_userId", (q) => q.eq("userId", viewer.userId))
      .take(500);
  },
});

/** The signed-in employer's postings, with applicant counts. */
export const listMyPostings = query({
  args: { sessionToken: v.string() },
  returns: v.array(v.object({ ...jobFields, applicantCount: v.number() })),
  handler: async (ctx, { sessionToken }) => {
    const viewer = await getViewer(ctx, sessionToken);
    if (!viewer) return [];
    const jobs = await ctx.db
      .query("jobs")
      .withIndex("by_postedBy", (q) => q.eq("postedBy", viewer.userId))
      .order("desc")
      .take(100);
    return await Promise.all(
      jobs.map(async (job) => {
        const apps = await ctx.db
          .query("jobApplications")
          .withIndex("by_jobId", (q) => q.eq("jobId", job._id))
          .take(500);
        return { ...job, applicantCount: apps.length };
      }),
    );
  },
});

export const listApplicants = query({
  args: { sessionToken: v.string(), jobId: v.id("jobs") },
  returns: v.array(
    v.object({
      _id: v.id("jobApplications"),
      _creationTime: v.number(),
      userId: v.string(),
      name: v.string(),
      avatarUrl: v.optional(v.string()),
      coverLetter: v.optional(v.string()),
      status: applicationStatus,
    }),
  ),
  handler: async (ctx, { sessionToken, jobId }) => {
    const viewer = await getViewer(ctx, sessionToken);
    const job = await ctx.db.get(jobId);
    if (!viewer || !job || !ownsJob(viewer, job)) return [];
    const apps = await ctx.db
      .query("jobApplications")
      .withIndex("by_jobId", (q) => q.eq("jobId", jobId))
      .order("desc")
      .take(200);
    return await Promise.all(
      apps.map(async (a) => {
        const prof = await publicProfileSummary(ctx, a.userId);
        return {
          _id: a._id,
          _creationTime: a._creationTime,
          userId: a.userId,
          name: prof.name,
          avatarUrl: prof.avatarUrl,
          coverLetter: a.coverLetter,
          status: a.status,
        };
      }),
    );
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

export const createJob = mutation({
  args: {
    sessionToken: v.string(),
    title: v.string(),
    company: v.string(),
    location: v.string(),
    type: v.union(
      v.literal("remote"),
      v.literal("hybrid"),
      v.literal("onsite"),
    ),
    salaryRange: v.optional(v.string()),
    description: v.string(),
    skills: v.array(v.string()),
    deadline: v.optional(v.number()),
  },
  returns: v.id("jobs"),
  handler: async (ctx, { sessionToken, ...args }) => {
    const viewer = requireRole(await requireViewer(ctx, sessionToken), ["EMPLOYER", "ADMIN"]);
    if (!args.title.trim() || !args.company.trim() || !args.description.trim()) {
      throw new ConvexError("Title, company and description are required");
    }
    // Employers' posts wait for an admin; admins' own posts go live straight away.
    const needsReview = !isAdmin(viewer.profile);
    return await ctx.db.insert("jobs", {
      title: args.title.trim().slice(0, 120),
      company: args.company.trim().slice(0, 120),
      location: args.location.trim().slice(0, 120),
      type: args.type,
      salaryRange: args.salaryRange?.trim().slice(0, 60) || undefined,
      description: args.description.trim().slice(0, 5000),
      skills: args.skills.map((s) => s.trim().slice(0, 40)).filter(Boolean).slice(0, 12),
      deadline: args.deadline,
      postedBy: viewer.userId,
      isActive: !needsReview,
      review: needsReview ? "pending" : undefined,
    });
  },
});

export const closeJob = mutation({
  args: { sessionToken: v.string(), id: v.id("jobs") },
  returns: v.null(),
  handler: async (ctx, { sessionToken, id }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const job = await ctx.db.get(id);
    if (!job) throw new ConvexError(NOT_FOUND);
    if (!ownsJob(viewer, job)) throw new ConvexError(NOT_ALLOWED);
    // Closing a post that is still in review withdraws it from the queue.
    await ctx.db.patch(id, { isActive: false, review: job.review === "pending" ? undefined : job.review });
    return null;
  },
});

export const applyToJob = mutation({
  args: {
    sessionToken: v.string(),
    jobId: v.id("jobs"),
    coverLetter: v.optional(v.string()),
    resumeUrl: v.optional(v.string()),
  },
  returns: v.id("jobApplications"),
  handler: async (ctx, { sessionToken, jobId, coverLetter, resumeUrl }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const userId = viewer.userId;
    const existing = await ctx.db
      .query("jobApplications")
      .withIndex("by_jobId_userId", (q) => q.eq("jobId", jobId).eq("userId", userId))
      .unique();
    if (existing) return existing._id;

    const job = await ctx.db.get(jobId);
    if (!job || !job.isActive) throw new ConvexError("This job is no longer open");
    if (job.postedBy === userId) throw new ConvexError("You cannot apply to your own job.");
    if (resumeUrl && !isHttpUrl(resumeUrl)) throw new ConvexError("The CV link must start with http:// or https://");

    const letter = coverLetter?.trim().slice(0, 5000) || undefined;
    const applicationId = await ctx.db.insert("jobApplications", {
      jobId,
      userId,
      coverLetter: letter,
      resumeUrl,
      status: "pending",
    });

    if (job.postedBy) {
      const conversationId = await getOrCreateConversation(ctx, userId, job.postedBy, job._id);
      await postDirectMessage(ctx, conversationId, userId, {
        content: `Hi! I just applied for ${job.title} at ${job.company}.` + (letter ? `\n\n${letter}` : ""),
      });
    }
    return applicationId;
  },
});

export const updateApplicationStatus = mutation({
  args: {
    sessionToken: v.string(),
    applicationId: v.id("jobApplications"),
    status: applicationStatus,
  },
  returns: v.null(),
  handler: async (ctx, { sessionToken, applicationId, status }) => {
    const viewer = await requireViewer(ctx, sessionToken);
    const app = await ctx.db.get(applicationId);
    if (!app) throw new ConvexError("Application not found");
    const job = await ctx.db.get(app.jobId);
    if (!job || !ownsJob(viewer, job)) throw new ConvexError(NOT_ALLOWED);
    await ctx.db.patch(applicationId, { status });
    return null;
  },
});
