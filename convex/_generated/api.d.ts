/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as authAccounts from "../authAccounts.js";
import type * as authActions from "../authActions.js";
import type * as certificates from "../certificates.js";
import type * as community from "../community.js";
import type * as courses from "../courses.js";
import type * as crons from "../crons.js";
import type * as enrollments from "../enrollments.js";
import type * as jobs from "../jobs.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_conversations from "../lib/conversations.js";
import type * as lib_profileHelpers from "../lib/profileHelpers.js";
import type * as lib_rateLimits from "../lib/rateLimits.js";
import type * as lib_sha256 from "../lib/sha256.js";
import type * as messages from "../messages.js";
import type * as payments from "../payments.js";
import type * as profiles from "../profiles.js";
import type * as reviews from "../reviews.js";
import type * as sessions from "../sessions.js";
import type * as settings from "../settings.js";
import type * as submissions from "../submissions.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  authAccounts: typeof authAccounts;
  authActions: typeof authActions;
  certificates: typeof certificates;
  community: typeof community;
  courses: typeof courses;
  crons: typeof crons;
  enrollments: typeof enrollments;
  jobs: typeof jobs;
  "lib/auth": typeof lib_auth;
  "lib/conversations": typeof lib_conversations;
  "lib/profileHelpers": typeof lib_profileHelpers;
  "lib/rateLimits": typeof lib_rateLimits;
  "lib/sha256": typeof lib_sha256;
  messages: typeof messages;
  payments: typeof payments;
  profiles: typeof profiles;
  reviews: typeof reviews;
  sessions: typeof sessions;
  settings: typeof settings;
  submissions: typeof submissions;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
