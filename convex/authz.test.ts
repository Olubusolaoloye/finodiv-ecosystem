/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { sha256Hex } from "./lib/sha256";

const modules = import.meta.glob("./**/*.ts");

type Role = "LEARNER" | "EDUCATOR" | "EMPLOYER" | "ADMIN" | "MOD";

function setup() {
  const t = convexTest(schema, modules);
  let n = 0;

  /** Creates an account with a live session and returns its token. */
  async function user(role: Role, name = `${role.toLowerCase()}${++n}`) {
    const userId = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
    const token = `${name}-session-token-`.padEnd(43, "x");
    const signupRole = role === "ADMIN" || role === "MOD" ? "LEARNER" : role;
    await t.mutation(internal.authAccounts.register, {
      email: `${name}@example.test`,
      passwordHash: "unused",
      userId,
      name,
      role: signupRole,
      tokenHash: sha256Hex(token),
    });
    if (signupRole !== role) {
      await t.run(async (ctx) => {
        const profile = await ctx.db.query("profiles").withIndex("by_userId", (q) => q.eq("userId", userId)).unique();
        await ctx.db.patch(profile!._id, { role });
      });
    }
    return { userId, token, name };
  }

  type LessonSpec = { title: string; content?: string; videoUrl?: string; xpReward?: number };

  /** A teacher's draft course with lessons, not yet sent for review. */
  async function draftCourse(teacher: { token: string }, title = "Solidity basics", lessons: LessonSpec[] = [{ title: "Intro" }]) {
    const id = await t.mutation(api.courses.create, {
      sessionToken: teacher.token,
      title,
      description: "Write, test and deploy smart contracts with Solidity.",
      price: 0,
      category: "Smart Contracts",
      level: "Beginner",
      duration: "2h",
    });
    for (const [orderIndex, lesson] of lessons.entries()) {
      await t.mutation(api.courses.addLesson, { sessionToken: teacher.token, courseId: id, orderIndex, xpReward: 10, ...lesson });
    }
    return id;
  }

  let reviewer: { token: string; userId: string } | null = null;

  /** A course that went through review: the teacher submits it and an admin approves it. */
  async function publishedCourse(teacher: { token: string }, title = "Solidity basics", lessons?: LessonSpec[]) {
    const id = await draftCourse(teacher, title, lessons);
    const result = await t.mutation(api.courses.submitForReview, { sessionToken: teacher.token, id });
    if (result === "pending") {
      reviewer ??= await user("ADMIN", "reviewer");
      await t.mutation(api.reviews.approveCourse, { sessionToken: reviewer.token, courseId: id });
    }
    return id;
  }

  return { t, user, draftCourse, publishedCourse };
}

describe("sha256", () => {
  test("matches the standard test vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"))
      .toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  });
});

describe("sessions", () => {
  test("an unknown token is treated as signed out", async () => {
    const { t } = setup();
    expect(await t.query(api.profiles.me, { sessionToken: "y".repeat(43) })).toBeNull();
    await expect(
      t.mutation(api.profiles.updateProfile, { sessionToken: "y".repeat(43), name: "Mallory" }),
    ).rejects.toThrow(/session has ended/);
  });

  test("signing out ends the session", async () => {
    const { t, user } = setup();
    const alice = await user("LEARNER", "alice");
    expect((await t.query(api.profiles.me, { sessionToken: alice.token }))?.email).toBe("alice@example.test");
    await t.mutation(api.sessions.signOut, { sessionToken: alice.token });
    expect(await t.query(api.profiles.me, { sessionToken: alice.token })).toBeNull();
  });

  test("expired sessions are refused by mutations and removed by the cleanup job", async () => {
    const { t, user } = setup();
    const alice = await user("LEARNER", "alice");
    await t.run(async (ctx) => {
      const session = await ctx.db.query("sessions").withIndex("by_tokenHash", (q) => q.eq("tokenHash", sha256Hex(alice.token))).unique();
      await ctx.db.patch(session!._id, { expiresAt: Date.now() - 1000 });
    });
    await expect(
      t.mutation(api.profiles.updateProfile, { sessionToken: alice.token, name: "Alice" }),
    ).rejects.toThrow(/session has ended/);
    await t.mutation(internal.sessions.deleteExpired, {});
    expect(await t.query(api.profiles.me, { sessionToken: alice.token })).toBeNull();
  });

  test("a banned person is signed out everywhere", async () => {
    const { t, user } = setup();
    const alice = await user("LEARNER", "alice");
    await t.mutation(internal.profiles.updateStatus, { userId: alice.userId, status: "banned" });
    expect(await t.query(api.profiles.me, { sessionToken: alice.token })).toBeNull();
  });
});

describe("profiles", () => {
  test("public profile queries never include email or wallet", async () => {
    const { t, user } = setup();
    const alice = await user("LEARNER", "alice");
    await t.mutation(api.profiles.setWallet, { sessionToken: alice.token, walletAddress: "0x" + "a".repeat(40) });
    const publicProfile = await t.query(api.profiles.getByUserId, { userId: alice.userId });
    expect(publicProfile?.name).toBe("alice");
    expect(publicProfile).not.toHaveProperty("email");
    expect(publicProfile).not.toHaveProperty("walletAddress");
    const board = await t.query(api.profiles.getLeaderboard, {});
    expect(board.length).toBe(1);
    expect(board[0]).not.toHaveProperty("email");
  });

  test("only admins can list accounts with emails", async () => {
    const { t, user } = setup();
    const learner = await user("LEARNER");
    const admin = await user("ADMIN");
    expect(await t.query(api.profiles.listAccounts, { sessionToken: learner.token })).toEqual([]);
    const accounts = await t.query(api.profiles.listAccounts, { sessionToken: admin.token });
    expect(accounts.map((a) => a.email).sort()).toEqual([`${admin.name}@example.test`, `${learner.name}@example.test`].sort());
  });

  test("updateProfile only ever changes the caller's own profile", async () => {
    const { t, user } = setup();
    const alice = await user("LEARNER", "alice");
    const mallory = await user("LEARNER", "mallory");
    await t.mutation(api.profiles.updateProfile, { sessionToken: mallory.token, name: "Not Alice" });
    expect((await t.query(api.profiles.getByUserId, { userId: alice.userId }))?.name).toBe("alice");
    expect((await t.query(api.profiles.getByUserId, { userId: mallory.userId }))?.name).toBe("Not Alice");
  });

  test("role changes are admin-only and cannot touch admins or the caller", async () => {
    const { t, user } = setup();
    const learner = await user("LEARNER");
    const target = await user("LEARNER");
    const admin = await user("ADMIN");
    const otherAdmin = await user("ADMIN");

    await expect(
      t.mutation(api.profiles.updateRole, { sessionToken: learner.token, userId: learner.userId, role: "EDUCATOR" }),
    ).rejects.toThrow(/permission/);
    await expect(
      t.mutation(api.profiles.updateRole, { sessionToken: admin.token, userId: admin.userId, role: "LEARNER" }),
    ).rejects.toThrow(/own role/);
    await expect(
      t.mutation(api.profiles.updateRole, { sessionToken: admin.token, userId: otherAdmin.userId, role: "LEARNER" }),
    ).rejects.toThrow(/Convex dashboard/);
    await expect(
      // @ts-expect-error ADMIN is not an assignable role
      t.mutation(api.profiles.updateRole, { sessionToken: admin.token, userId: target.userId, role: "ADMIN" }),
    ).rejects.toThrow();

    await t.mutation(api.profiles.updateRole, { sessionToken: admin.token, userId: target.userId, role: "EDUCATOR" });
    expect((await t.query(api.profiles.getByUserId, { userId: target.userId }))?.role).toBe("EDUCATOR");
  });

  test("a rejected avatar upload never deletes the file", async () => {
    const { t, user } = setup();
    const alice = await user("LEARNER", "alice");
    const storageId = await t.run((ctx) => ctx.storage.store(new Blob(["voice"], { type: "audio/webm" })));
    await expect(
      t.mutation(api.profiles.setAvatar, { sessionToken: alice.token, storageId }),
    ).rejects.toThrow(/must be an image/);
    expect(await t.run((ctx) => ctx.storage.getUrl(storageId))).not.toBeNull();
  });
});

describe("courses", () => {
  test("only educators and admins create courses, and only owners or admins edit them", async () => {
    const { t, user, publishedCourse } = setup();
    const learner = await user("LEARNER");
    const owner = await user("EDUCATOR");
    const rival = await user("EDUCATOR");
    const admin = await user("ADMIN");

    await expect(publishedCourse(learner)).rejects.toThrow(/permission/);
    const id = await publishedCourse(owner);
    const course = await t.query(api.courses.getById, { id });
    expect(course?.instructorId).toBe(owner.userId);

    await expect(t.mutation(api.courses.update, { sessionToken: rival.token, id, title: "Mine now" })).rejects.toThrow(/permission/);
    await expect(t.mutation(api.courses.deleteById, { sessionToken: rival.token, id })).rejects.toThrow(/permission/);
    await expect(
      t.mutation(api.courses.addLesson, { sessionToken: rival.token, courseId: id, title: "Spam", orderIndex: 0, xpReward: 500 }),
    ).rejects.toThrow(/permission/);

    await t.mutation(api.courses.update, { sessionToken: admin.token, id, title: "Solidity, revised" });
    expect((await t.query(api.courses.getById, { id }))?.title).toBe("Solidity, revised");
  });

  test("drafts stay hidden from everyone but their teacher", async () => {
    const { t, user } = setup();
    const owner = await user("EDUCATOR");
    const learner = await user("LEARNER");
    const id = await t.mutation(api.courses.create, {
      sessionToken: owner.token, title: "Draft", description: "", price: 10, category: "DeFi", level: "Advanced", duration: "1h",
    });
    expect(await t.query(api.courses.getById, { id })).toBeNull();
    expect(await t.query(api.courses.getById, { id, sessionToken: learner.token })).toBeNull();
    expect((await t.query(api.courses.getById, { id, sessionToken: owner.token }))?.title).toBe("Draft");
  });

  test("lesson material is only for enrolled learners and teachers", async () => {
    const { t, user, publishedCourse } = setup();
    const owner = await user("EDUCATOR");
    const learner = await user("LEARNER");
    const id = await publishedCourse(owner, "Solidity basics", [
      { title: "Intro", content: "Secret notes", videoUrl: "https://video.test/1" },
    ]);

    const outline = await t.query(api.courses.getLessons, { courseId: id });
    expect(outline[0].title).toBe("Intro");
    expect(outline[0]).not.toHaveProperty("content");
    expect(outline[0]).not.toHaveProperty("videoUrl");

    expect(await t.query(api.courses.getLessonContent, { sessionToken: learner.token, courseId: id })).toEqual([]);
    await t.mutation(api.enrollments.enroll, { sessionToken: learner.token, courseId: id });
    const lessons = await t.query(api.courses.getLessonContent, { sessionToken: learner.token, courseId: id });
    expect(lessons[0].content).toBe("Secret notes");
  });
});

describe("course review", () => {
  test("a course goes live only after an admin approves it", async () => {
    const { t, user, draftCourse } = setup();
    const teacher = await user("EDUCATOR");
    const learner = await user("LEARNER");
    const admin = await user("ADMIN");
    const id = await draftCourse(teacher);

    await expect(t.mutation(api.courses.publish, { sessionToken: teacher.token, id })).rejects.toThrow(/permission/);
    expect(await t.mutation(api.courses.submitForReview, { sessionToken: teacher.token, id })).toBe("pending");
    expect(await t.query(api.courses.listPublished, {})).toEqual([]);

    // Nobody but an admin sees or decides the queue.
    expect(await t.query(api.reviews.queue, { sessionToken: learner.token })).toEqual({ courses: [], jobs: [] });
    expect(await t.query(api.reviews.pendingCount, { sessionToken: teacher.token })).toBe(0);
    await expect(t.mutation(api.reviews.approveCourse, { sessionToken: teacher.token, courseId: id })).rejects.toThrow(/permission/);

    const queue = await t.query(api.reviews.queue, { sessionToken: admin.token });
    expect(queue.courses.map((c) => c.title)).toEqual(["Solidity basics"]);
    expect(queue.courses[0].lessons).toEqual([{ title: "Intro", hasVideo: false, hasNotes: false }]);
    expect(await t.query(api.reviews.pendingCount, { sessionToken: admin.token })).toBe(1);

    await t.mutation(api.reviews.approveCourse, { sessionToken: admin.token, courseId: id });
    expect((await t.query(api.courses.listPublished, {})).map((c) => c._id)).toEqual([id]);
    expect(await t.query(api.messages.unreadTotal, { sessionToken: teacher.token })).toBe(1);
    expect(await t.query(api.reviews.pendingCount, { sessionToken: admin.token })).toBe(0);
  });

  test("teachers can change a course while it is a draft or sent back, but not in review or once live", async () => {
    const { t, user, draftCourse } = setup();
    const teacher = await user("EDUCATOR");
    const admin = await user("ADMIN");
    const id = await draftCourse(teacher);
    await t.mutation(api.courses.submitForReview, { sessionToken: teacher.token, id });

    await expect(t.mutation(api.courses.update, { sessionToken: teacher.token, id, title: "Sneaky edit" })).rejects.toThrow(/waiting for review/);
    await expect(
      t.mutation(api.reviews.requestCourseChanges, { sessionToken: admin.token, courseId: id, note: "  " }),
    ).rejects.toThrow(/short note/);
    await t.mutation(api.reviews.requestCourseChanges, { sessionToken: admin.token, courseId: id, note: "Add a video to the intro." });

    const [row] = await t.query(api.submissions.instructorCourses, { sessionToken: teacher.token });
    expect(row).toMatchObject({ review: "changes_requested", reviewNote: "Add a video to the intro.", lessonCount: 1 });
    const thread = await t.query(api.messages.listConversations, { sessionToken: teacher.token });
    expect(thread[0].lastMessagePreview).toMatch(/needs changes/);

    await t.mutation(api.courses.replaceLessons, {
      sessionToken: teacher.token, courseId: id,
      lessons: [{ title: "Intro", videoUrl: "https://video.test/intro", xpReward: 10 }, { title: "Deploying", xpReward: 20 }],
    });
    await t.mutation(api.courses.submitForReview, { sessionToken: teacher.token, id });
    await t.mutation(api.reviews.approveCourse, { sessionToken: admin.token, courseId: id });

    await expect(t.mutation(api.courses.update, { sessionToken: teacher.token, id, title: "Bait and switch" })).rejects.toThrow(/live/);
    await expect(
      t.mutation(api.courses.addLesson, { sessionToken: teacher.token, courseId: id, title: "Extra", orderIndex: 2, xpReward: 500 }),
    ).rejects.toThrow(/live/);
    await expect(t.mutation(api.courses.deleteById, { sessionToken: teacher.token, id })).rejects.toThrow(/live/);
    expect((await t.query(api.courses.getLessons, { courseId: id })).map((l) => l.title)).toEqual(["Intro", "Deploying"]);
  });

  test("a course needs lessons before review, and can be withdrawn to edit", async () => {
    const { t, user, draftCourse } = setup();
    const teacher = await user("EDUCATOR");
    const empty = await draftCourse(teacher, "Empty", []);
    await expect(t.mutation(api.courses.submitForReview, { sessionToken: teacher.token, id: empty })).rejects.toThrow(/at least one lesson/);

    const id = await draftCourse(teacher);
    await t.mutation(api.courses.submitForReview, { sessionToken: teacher.token, id });
    await t.mutation(api.courses.withdrawFromReview, { sessionToken: teacher.token, id });
    await t.mutation(api.courses.update, { sessionToken: teacher.token, id, title: "Solidity basics, second draft" });
    expect((await t.query(api.courses.getById, { id, sessionToken: teacher.token }))?.review).toBeUndefined();
  });

  test("admins' own courses go live without review", async () => {
    const { t, user, draftCourse } = setup();
    const admin = await user("ADMIN");
    const id = await draftCourse(admin);
    expect(await t.mutation(api.courses.submitForReview, { sessionToken: admin.token, id })).toBe("published");
    expect((await t.query(api.courses.getById, { id }))?.isPublished).toBe(true);
  });
});

describe("learning", () => {
  test("lessons from another course cannot be completed for XP", async () => {
    const { t, user, publishedCourse } = setup();
    const teacher = await user("EDUCATOR");
    const learner = await user("LEARNER");
    const enrolled = await publishedCourse(teacher, "Enrolled");
    const other = await publishedCourse(teacher, "Other", [{ title: "Big XP", xpReward: 500 }]);
    const [otherLesson] = await t.query(api.courses.getLessons, { courseId: other });
    await t.mutation(api.enrollments.enroll, { sessionToken: learner.token, courseId: enrolled });
    await expect(
      t.mutation(api.enrollments.completeLesson, { sessionToken: learner.token, courseId: enrolled, lessonId: otherLesson._id }),
    ).rejects.toThrow(/does not exist/);
    expect((await t.query(api.profiles.me, { sessionToken: learner.token }))?.xp).toBe(0);
  });

  test("XP for a lesson is awarded once", async () => {
    const { t, user, publishedCourse } = setup();
    const teacher = await user("EDUCATOR");
    const learner = await user("LEARNER");
    const courseId = await publishedCourse(teacher, "Solidity basics", [{ title: "One", xpReward: 25 }]);
    const [lesson] = await t.query(api.courses.getLessons, { courseId });
    await t.mutation(api.enrollments.enroll, { sessionToken: learner.token, courseId });
    await t.mutation(api.enrollments.completeLesson, { sessionToken: learner.token, courseId, lessonId: lesson._id });
    await t.mutation(api.enrollments.completeLesson, { sessionToken: learner.token, courseId, lessonId: lesson._id });
    expect((await t.query(api.profiles.me, { sessionToken: learner.token }))?.xp).toBe(25);
  });

  test("grading is limited to the course's teachers", async () => {
    const { t, user, publishedCourse } = setup();
    const teacher = await user("EDUCATOR");
    const rival = await user("EDUCATOR");
    const learner = await user("LEARNER");
    const outsider = await user("LEARNER");
    const courseId = await publishedCourse(teacher);
    const assignmentId = await t.mutation(api.submissions.createAssignment, {
      sessionToken: teacher.token, courseId, title: "Build a token", description: "", maxGrade: 50,
    });

    await expect(
      t.mutation(api.submissions.createAssignment, { sessionToken: rival.token, courseId, title: "Fake", description: "", maxGrade: 10 }),
    ).rejects.toThrow(/permission/);
    await expect(
      t.mutation(api.submissions.submit, { sessionToken: outsider.token, assignmentId, courseId, content: "Not enrolled" }),
    ).rejects.toThrow(/Enrol/);

    await t.mutation(api.enrollments.enroll, { sessionToken: learner.token, courseId });
    const submissionId = await t.mutation(api.submissions.submit, { sessionToken: learner.token, assignmentId, courseId, content: "My token" });

    await expect(t.mutation(api.submissions.grade, { sessionToken: rival.token, submissionId, grade: 50 })).rejects.toThrow(/permission/);
    await expect(t.mutation(api.submissions.returnToStudent, { sessionToken: learner.token, submissionId })).rejects.toThrow(/permission/);
    expect(await t.query(api.submissions.courseGradebook, { sessionToken: rival.token, courseId })).toBeNull();
    expect(await t.query(api.submissions.listByCourse, { sessionToken: outsider.token, courseId })).toEqual([]);

    await t.mutation(api.submissions.grade, { sessionToken: teacher.token, submissionId, grade: 42, feedback: "Good" });
    const mine = await t.query(api.submissions.listByUser, { sessionToken: learner.token });
    expect(mine[0].grade).toBe(42);
    expect(await t.query(api.submissions.listByUser, { sessionToken: outsider.token })).toEqual([]);
  });

  test("only the certificate's owner can mint it", async () => {
    const { t, user, publishedCourse } = setup();
    const teacher = await user("EDUCATOR");
    const owner = await user("LEARNER");
    const thief = await user("LEARNER");
    const courseId = await publishedCourse(teacher);
    const certificateId = await t.mutation(internal.certificates.issue, { userId: owner.userId, courseId });
    const wallet = "0x" + "b".repeat(40);
    await expect(
      t.mutation(api.certificates.startMinting, { sessionToken: thief.token, certificateId, walletAddress: wallet }),
    ).rejects.toThrow(/permission/);
    await t.mutation(api.certificates.startMinting, { sessionToken: owner.token, certificateId, walletAddress: wallet });
    const cert = await t.query(api.certificates.getForUserCourse, { userId: owner.userId, courseId });
    expect(cert?.status).toBe("minting");
  });
});

const JOB = {
  title: "Solidity engineer", company: "Acme", location: "Lagos", type: "remote" as const,
  description: "Build and audit contracts", skills: ["Solidity"],
};

describe("jobs", () => {
  test("only employers post jobs, and only the poster manages them", async () => {
    const { t, user } = setup();
    const learner = await user("LEARNER");
    const employer = await user("EMPLOYER");
    const rival = await user("EMPLOYER");
    const admin = await user("ADMIN");

    await expect(t.mutation(api.jobs.createJob, { sessionToken: learner.token, ...JOB })).rejects.toThrow(/permission/);
    const jobId = await t.mutation(api.jobs.createJob, { sessionToken: employer.token, ...JOB });
    await t.mutation(api.reviews.approveJob, { sessionToken: admin.token, jobId });
    expect((await t.query(api.jobs.getById, { id: jobId }))?.postedBy).toBe(employer.userId);

    await expect(t.mutation(api.jobs.applyToJob, { sessionToken: employer.token, jobId })).rejects.toThrow(/own job/);
    const applicationId = await t.mutation(api.jobs.applyToJob, { sessionToken: learner.token, jobId, coverLetter: "Hire me" });

    expect(await t.query(api.jobs.listApplicants, { sessionToken: rival.token, jobId })).toEqual([]);
    expect(await t.query(api.jobs.getApplicationsForJob, { sessionToken: rival.token, jobId })).toEqual([]);
    await expect(
      t.mutation(api.jobs.updateApplicationStatus, { sessionToken: rival.token, applicationId, status: "rejected" }),
    ).rejects.toThrow(/permission/);
    await expect(t.mutation(api.jobs.closeJob, { sessionToken: rival.token, id: jobId })).rejects.toThrow(/permission/);

    const applicants = await t.query(api.jobs.listApplicants, { sessionToken: employer.token, jobId });
    expect(applicants.map((a) => a.coverLetter)).toEqual(["Hire me"]);
    await t.mutation(api.jobs.updateApplicationStatus, { sessionToken: employer.token, applicationId, status: "reviewed" });
    await t.mutation(api.jobs.closeJob, { sessionToken: employer.token, id: jobId });
  });
});

describe("job review", () => {
  test("employers' posts stay off the board until an admin approves them", async () => {
    const { t, user } = setup();
    const employer = await user("EMPLOYER");
    const learner = await user("LEARNER");
    const admin = await user("ADMIN");
    const jobId = await t.mutation(api.jobs.createJob, { sessionToken: employer.token, ...JOB });

    expect(await t.query(api.jobs.listActive, {})).toEqual([]);
    expect(await t.query(api.jobs.listByEmployer, { postedBy: employer.userId })).toEqual([]);
    expect(await t.query(api.jobs.getById, { id: jobId })).toBeNull();
    expect(await t.query(api.jobs.getById, { id: jobId, sessionToken: learner.token })).toBeNull();
    expect((await t.query(api.jobs.getById, { id: jobId, sessionToken: employer.token }))?.review).toBe("pending");
    await expect(t.mutation(api.jobs.applyToJob, { sessionToken: learner.token, jobId })).rejects.toThrow(/no longer open/);
    await expect(t.mutation(api.reviews.approveJob, { sessionToken: employer.token, jobId })).rejects.toThrow(/permission/);

    const [mine] = await t.query(api.jobs.listMyPostings, { sessionToken: employer.token });
    expect(mine).toMatchObject({ review: "pending", isActive: false });
    expect((await t.query(api.reviews.queue, { sessionToken: admin.token })).jobs[0]).toMatchObject({ title: JOB.title, employerName: employer.name });

    await t.mutation(api.reviews.approveJob, { sessionToken: admin.token, jobId });
    expect((await t.query(api.jobs.listActive, {})).map((j) => j._id)).toEqual([jobId]);
    expect(await t.query(api.messages.unreadTotal, { sessionToken: employer.token })).toBe(1);
  });

  test("a declined post keeps the admin's note, and posts can be withdrawn from review", async () => {
    const { t, user } = setup();
    const employer = await user("EMPLOYER");
    const admin = await user("ADMIN");
    const declined = await t.mutation(api.jobs.createJob, { sessionToken: employer.token, ...JOB });
    await t.mutation(api.reviews.declineJob, { sessionToken: admin.token, jobId: declined, note: "Add the salary range." });
    const withdrawn = await t.mutation(api.jobs.createJob, { sessionToken: employer.token, ...JOB, title: "Second try" });
    await t.mutation(api.jobs.closeJob, { sessionToken: employer.token, id: withdrawn });

    const postings = await t.query(api.jobs.listMyPostings, { sessionToken: employer.token });
    expect(postings.find((j) => j._id === declined)).toMatchObject({ review: "declined", reviewNote: "Add the salary range.", isActive: false });
    expect(postings.find((j) => j._id === withdrawn)).toMatchObject({ isActive: false });
    expect(postings.find((j) => j._id === withdrawn)?.review).toBeUndefined();
    expect(await t.query(api.reviews.pendingCount, { sessionToken: admin.token })).toBe(0);
  });

  test("admins' own posts go straight on the board", async () => {
    const { t, user } = setup();
    const admin = await user("ADMIN");
    const jobId = await t.mutation(api.jobs.createJob, { sessionToken: admin.token, ...JOB });
    expect((await t.query(api.jobs.listActive, {})).map((j) => j._id)).toEqual([jobId]);
  });
});

describe("direct messages", () => {
  test("only the two participants can read or write a conversation", async () => {
    const { t, user } = setup();
    const alice = await user("LEARNER", "alice");
    const bob = await user("EMPLOYER", "bob");
    const eve = await user("LEARNER", "eve");

    const conversationId = await t.mutation(api.messages.startConversation, { sessionToken: alice.token, otherUserId: bob.userId });
    await t.mutation(api.messages.send, { sessionToken: alice.token, conversationId, content: "Hello Bob" });

    expect(await t.query(api.messages.listMessages, { sessionToken: eve.token, conversationId })).toEqual([]);
    await expect(
      t.mutation(api.messages.send, { sessionToken: eve.token, conversationId, content: "Hi from Eve" }),
    ).rejects.toThrow(/not found/i);

    expect(await t.query(api.messages.unreadTotal, { sessionToken: bob.token })).toBe(1);
    const thread = await t.query(api.messages.listMessages, { sessionToken: bob.token, conversationId });
    expect(thread.map((m) => m.content)).toEqual(["Hello Bob"]);
    await t.mutation(api.messages.markRead, { sessionToken: bob.token, conversationId });
    expect(await t.query(api.messages.unreadTotal, { sessionToken: bob.token })).toBe(0);
    expect(await t.query(api.messages.listConversations, { sessionToken: eve.token })).toEqual([]);
  });
});

describe("chat rooms", () => {
  test("members post, moderators pin, and people delete only their own messages", async () => {
    const { t, user } = setup();
    const alice = await user("LEARNER", "alice");
    const bob = await user("LEARNER", "bob");
    const mod = await user("MOD", "mod");

    const roomId = await t.mutation(api.community.createRoom, {
      sessionToken: alice.token, name: "Solidity", slug: "solidity-1", description: "", iconColor: "#2563EB",
    });
    await expect(
      t.mutation(api.community.sendMessage, { sessionToken: bob.token, roomId, content: "Not a member" }),
    ).rejects.toThrow(/Join the room/);

    await t.mutation(api.community.joinRoom, { sessionToken: alice.token, roomId });
    const messageId = await t.mutation(api.community.sendMessage, { sessionToken: alice.token, roomId, content: "gm" });

    await expect(t.mutation(api.community.pinMessage, { sessionToken: alice.token, messageId, isPinned: true })).rejects.toThrow(/permission/);
    await expect(t.mutation(api.community.deleteMessage, { sessionToken: bob.token, messageId })).rejects.toThrow(/permission/);
    await t.mutation(api.community.pinMessage, { sessionToken: mod.token, messageId, isPinned: true });

    const messages = await t.query(api.community.listMessagesWithProfiles, { roomId });
    expect(messages[0]).toMatchObject({ content: "gm", isPinned: true, userId: alice.userId });
    expect(messages[0]).not.toHaveProperty("imageStorageId");

    await t.mutation(api.community.deleteMessage, { sessionToken: alice.token, messageId });
    expect(await t.query(api.community.listMessagesWithProfiles, { roomId })).toEqual([]);
  });
});

describe("platform settings", () => {
  test("only admins change platform settings", async () => {
    const { t, user } = setup();
    const learner = await user("LEARNER");
    const admin = await user("ADMIN");
    await expect(t.mutation(api.settings.update, { sessionToken: learner.token, maintenanceMode: true })).rejects.toThrow(/permission/);
    await t.mutation(api.settings.update, { sessionToken: admin.token, allowSignups: false, announcement: "Back soon" });
    const settings = await t.query(api.settings.get, {});
    expect(settings).toMatchObject({ allowSignups: false, maintenanceMode: false, announcement: "Back soon" });
  });
});

describe("payments", () => {
  test("payments are recorded for the caller and cannot be confirmed from the client", async () => {
    const { t, user, publishedCourse } = setup();
    const teacher = await user("EDUCATOR");
    const learner = await user("LEARNER");
    const courseId = await publishedCourse(teacher);
    const paymentId: Id<"payments"> = await t.mutation(api.payments.create, {
      sessionToken: learner.token, courseId, amount: 20, method: "fiat_paystack",
    });
    expect((await t.query(api.payments.getByUser, { sessionToken: learner.token })).map((p) => p.userId)).toEqual([learner.userId]);
    expect(await t.query(api.payments.getByUserCourse, { sessionToken: learner.token, courseId })).toBeNull();
    await t.mutation(internal.payments.confirm, { paymentId, reference: "PSK-1" });
    expect((await t.query(api.payments.getByUserCourse, { sessionToken: learner.token, courseId }))?.status).toBe("confirmed");
  });
});
