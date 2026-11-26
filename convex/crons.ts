import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Queries cannot read the clock, so expired sessions are removed here instead.
crons.interval("delete expired sessions", { hours: 1 }, internal.sessions.deleteExpired, {});

export default crons;
