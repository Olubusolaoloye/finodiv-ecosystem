import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { getProfile } from "./profileHelpers";
import { sha256Hex } from "./sha256";

// Session-token auth. The app signs people in with its own email + password
// actions, which issue a random bearer token. Functions receive that token as
// `sessionToken` and resolve the caller here, so identity always comes from
// the server's sessions table and never from a user id the client supplies.

export type Role = Doc<"profiles">["role"];

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const SIGNED_OUT = "Your session has ended. Log in again.";
export const NOT_ALLOWED = "You do not have permission to do that.";
export const NOT_FOUND = "That item does not exist or was removed.";

export interface Viewer {
  userId: string;
  profile: Doc<"profiles">;
  sessionId: Id<"sessions">;
}

export const hashSessionToken = (token: string) => sha256Hex(token);

async function findSession(ctx: QueryCtx, sessionToken: string | undefined) {
  // Tokens are 43 characters of base64url; reject anything implausible before touching the index.
  if (!sessionToken || sessionToken.length < 32 || sessionToken.length > 128) return null;
  return await ctx.db
    .query("sessions")
    .withIndex("by_tokenHash", (q) => q.eq("tokenHash", hashSessionToken(sessionToken)))
    .unique();
}

async function resolve(ctx: QueryCtx, sessionToken: string | undefined, now?: number) {
  const session = await findSession(ctx, sessionToken);
  if (!session) return null;
  if (now !== undefined && session.expiresAt <= now) return null;
  const profile = await getProfile(ctx, session.userId);
  if (!profile || profile.status !== "active") return null;
  return { userId: session.userId, profile, sessionId: session._id } satisfies Viewer;
}

/**
 * The signed-in caller, or null. Queries may not read the clock, so this does
 * not check expiry; the sessions cron deletes expired rows, which also
 * invalidates any query that depended on them.
 */
export async function getViewer(ctx: QueryCtx, sessionToken: string | undefined): Promise<Viewer | null> {
  return await resolve(ctx, sessionToken);
}

/** For mutations: the signed-in caller, with expiry enforced. Throws when there is none. */
export async function requireViewer(ctx: MutationCtx, sessionToken: string): Promise<Viewer> {
  const viewer = await resolve(ctx, sessionToken, Date.now());
  if (!viewer) throw new ConvexError(SIGNED_OUT);
  return viewer;
}

export const isAdmin = (profile: Doc<"profiles">) => profile.role === "ADMIN";
export const isStaff = (profile: Doc<"profiles">) => profile.role === "ADMIN" || profile.role === "MOD";

export function requireRole(viewer: Viewer, roles: Role[]): Viewer {
  if (!roles.includes(viewer.profile.role)) throw new ConvexError(NOT_ALLOWED);
  return viewer;
}

export async function requireAdmin(ctx: MutationCtx, sessionToken: string): Promise<Viewer> {
  return requireRole(await requireViewer(ctx, sessionToken), ["ADMIN"]);
}

/** True when the caller teaches the course or is an admin. */
export function canManage(viewer: Viewer, course: Doc<"courses">) {
  return course.instructorId === viewer.userId || isAdmin(viewer.profile);
}

/** Loads a course the caller may edit, or throws. */
export async function requireManagedCourse(ctx: MutationCtx, viewer: Viewer, courseId: Id<"courses">) {
  const course = await ctx.db.get(courseId);
  if (!course) throw new ConvexError(NOT_FOUND);
  if (!canManage(viewer, course)) throw new ConvexError(NOT_ALLOWED);
  return course;
}

/** Trims a string and caps its length; returns undefined for undefined. */
export function clean(value: string | undefined, max: number) {
  return value === undefined ? undefined : value.trim().slice(0, max);
}

export function isHttpUrl(value: string) {
  return /^https?:\/\/\S+$/i.test(value);
}
