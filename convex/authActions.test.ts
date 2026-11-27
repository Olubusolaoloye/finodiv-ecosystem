// @vitest-environment node
/// <reference types="vite/client" />
// The sign-in actions use node:crypto (scrypt), so this file runs under Node.
import { createHash } from "node:crypto";
import { convexTest } from "convex-test";
import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

/** A test backend with the rate limiter component installed, as in convex.config.ts. */
function newT() {
  const t = convexTest(schema, modules);
  rateLimiterTest.register(t);
  return t;
}

const signUp = (t: ReturnType<typeof convexTest>, email = "ada@example.test", password = "correct horse") =>
  t.action(api.authActions.signUp, { email, password, name: "Ada", role: "LEARNER" });

describe("sign up and log in", () => {
  test("sign-up creates the account, profile and a working session", async () => {
    const t = newT();
    const result = await signUp(t, "  Ada@Example.TEST ");
    expect(result.error).toBeUndefined();
    expect(result.email).toBe("ada@example.test");
    const me = await t.query(api.profiles.me, { sessionToken: result.sessionToken! });
    expect(me).toMatchObject({ name: "Ada", role: "LEARNER", email: "ada@example.test" });

    const stored = await t.run((ctx) => ctx.db.query("authAccounts").first());
    expect(stored?.passwordHash.startsWith("scrypt$")).toBe(true);
  });

  test("an email can only be registered once, and short passwords are refused", async () => {
    const t = newT();
    await signUp(t);
    expect((await signUp(t)).error).toMatch(/already exists/);
    expect((await signUp(t, "new@example.test", "short")).error).toMatch(/at least 8/);
  });

  test("log in checks the password and issues a fresh session", async () => {
    const t = newT();
    await signUp(t);
    expect((await t.action(api.authActions.signIn, { email: "ada@example.test", password: "wrong password" })).error)
      .toBe("Incorrect email or password.");
    expect((await t.action(api.authActions.signIn, { email: "nobody@example.test", password: "correct horse" })).error)
      .toBe("Incorrect email or password.");
    const ok = await t.action(api.authActions.signIn, { email: "ADA@example.test", password: "correct horse" });
    expect(await t.query(api.profiles.me, { sessionToken: ok.sessionToken! })).not.toBeNull();
  });

  test("old SHA-256 password hashes still work and are upgraded to scrypt", async () => {
    const t = newT();
    const salt = "a1b2c3d4";
    await t.run(async (ctx) => {
      await ctx.db.insert("authAccounts", {
        email: "legacy@example.test",
        passwordHash: `${salt}:${createHash("sha256").update(`${salt}:old password`).digest("hex")}`,
        userId: "legacy-user",
      });
      await ctx.db.insert("profiles", { userId: "legacy-user", name: "Legacy", email: "legacy@example.test", role: "LEARNER", xp: 0, status: "active" });
    });
    const result = await t.action(api.authActions.signIn, { email: "legacy@example.test", password: "old password" });
    expect(result.error).toBeUndefined();
    const stored = await t.run((ctx) => ctx.db.query("authAccounts").first());
    expect(stored?.passwordHash.startsWith("scrypt$")).toBe(true);
    const again = await t.action(api.authActions.signIn, { email: "legacy@example.test", password: "old password" });
    expect(again.error).toBeUndefined();
  });

  test("suspended accounts cannot log in", async () => {
    const t = newT();
    await signUp(t);
    await t.run(async (ctx) => {
      const profile = await ctx.db.query("profiles").first();
      await ctx.db.patch(profile!._id, { status: "banned" });
    });
    expect((await t.action(api.authActions.signIn, { email: "ada@example.test", password: "correct horse" })).error)
      .toMatch(/suspended/);
  });

  test("paused sign-ups and logins are enforced on the server, with admins still able to log in", async () => {
    const t = newT();
    await signUp(t);
    await signUp(t, "boss@example.test", "admin password");
    await t.run(async (ctx) => {
      const boss = await ctx.db.query("profiles").withIndex("by_email", (q) => q.eq("email", "boss@example.test")).unique();
      await ctx.db.patch(boss!._id, { role: "ADMIN" });
      await ctx.db.insert("systemSettings", {
        key: "global", maintenanceMode: false, allowSignups: false, allowLogins: false, siteName: "FINODIV", supportEmail: "help@example.test",
      });
    });
    expect((await signUp(t, "late@example.test")).error).toMatch(/paused/);
    expect((await t.action(api.authActions.signIn, { email: "ada@example.test", password: "correct horse" })).error).toMatch(/paused/);
    expect((await t.action(api.authActions.signIn, { email: "boss@example.test", password: "admin password" })).error).toBeUndefined();
  });
});

describe("change password", () => {
  test("needs the current password and logs out the person's other sessions", async () => {
    const t = newT();
    const first = await signUp(t);
    const second = await t.action(api.authActions.signIn, { email: "ada@example.test", password: "correct horse" });

    const wrong = await t.action(api.authActions.changePassword, {
      sessionToken: second.sessionToken!, currentPassword: "not it", newPassword: "brand new password",
    });
    expect(wrong).toEqual({ ok: false, error: "Current password is incorrect." });

    const ok = await t.action(api.authActions.changePassword, {
      sessionToken: second.sessionToken!, currentPassword: "correct horse", newPassword: "brand new password",
    });
    expect(ok).toEqual({ ok: true });
    expect(await t.query(api.profiles.me, { sessionToken: first.sessionToken! })).toBeNull();
    expect(await t.query(api.profiles.me, { sessionToken: second.sessionToken! })).not.toBeNull();

    expect((await t.action(api.authActions.signIn, { email: "ada@example.test", password: "correct horse" })).error).toBeDefined();
    expect((await t.action(api.authActions.signIn, { email: "ada@example.test", password: "brand new password" })).error).toBeUndefined();
  });

  test("a made-up session token cannot change anyone's password", async () => {
    const t = newT();
    await signUp(t);
    const result = await t.action(api.authActions.changePassword, {
      sessionToken: "z".repeat(43), currentPassword: "correct horse", newPassword: "attacker password",
    });
    expect(result).toEqual({ ok: false, error: "Your session has ended. Log in again." });
  });
});

describe("rate limits", () => {
  const login = (t: ReturnType<typeof newT>, email: string, password: string) =>
    t.action(api.authActions.signIn, { email, password });

  test("five wrong passwords lock that email for a while, even for the right password", async () => {
    const t = newT();
    await signUp(t);
    await signUp(t, "grace@example.test", "another password");
    for (let i = 0; i < 5; i++) {
      expect((await login(t, "ada@example.test", `guess ${i}`)).error).toBe("Incorrect email or password.");
    }
    expect((await login(t, "ada@example.test", "correct horse")).error).toMatch(/Too many login attempts\. Try again in \d+ minutes?\./);
    // Other people are not affected.
    expect((await login(t, "grace@example.test", "another password")).error).toBeUndefined();
  });

  test("a successful login clears the count", async () => {
    const t = newT();
    await signUp(t);
    for (let i = 0; i < 4; i++) await login(t, "ada@example.test", `guess ${i}`);
    expect((await login(t, "ada@example.test", "correct horse")).error).toBeUndefined();
    for (let i = 0; i < 4; i++) await login(t, "ada@example.test", `guess again ${i}`);
    expect((await login(t, "ada@example.test", "correct horse")).error).toBeUndefined();
  });

  test("unknown emails are limited the same way, so the limit does not reveal who has an account", async () => {
    const t = newT();
    for (let i = 0; i < 5; i++) {
      expect((await login(t, "nobody@example.test", `guess ${i}`)).error).toBe("Incorrect email or password.");
    }
    expect((await login(t, "nobody@example.test", "guess 6")).error).toMatch(/Too many login attempts/);
  });

  test("wrong current passwords on the change-password form are limited per account", async () => {
    const t = newT();
    const { sessionToken } = await signUp(t);
    for (let i = 0; i < 5; i++) {
      const wrong = await t.action(api.authActions.changePassword, { sessionToken: sessionToken!, currentPassword: `guess ${i}`, newPassword: "brand new password" });
      expect(wrong.error).toBe("Current password is incorrect.");
    }
    const locked = await t.action(api.authActions.changePassword, { sessionToken: sessionToken!, currentPassword: "correct horse", newPassword: "brand new password" });
    expect(locked).toMatchObject({ ok: false, error: expect.stringMatching(/Too many attempts/) });
  });

  test("a burst of sign-ups is slowed down across the platform", async () => {
    const t = newT();
    for (let i = 0; i < 30; i++) {
      expect((await signUp(t, `person${i}@example.test`)).error).toBeUndefined();
    }
    expect((await signUp(t, "one-too-many@example.test")).error).toMatch(/Too many sign-ups right now/);
  }, 60_000);
});
