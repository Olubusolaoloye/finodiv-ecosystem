// @vitest-environment node
/// <reference types="vite/client" />
// The sign-in actions use node:crypto (scrypt), so this file runs under Node.
import { createHash } from "node:crypto";
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const signUp = (t: ReturnType<typeof convexTest>, email = "ada@example.test", password = "correct horse") =>
  t.action(api.authActions.signUp, { email, password, name: "Ada", role: "LEARNER" });

describe("sign up and log in", () => {
  test("sign-up creates the account, profile and a working session", async () => {
    const t = convexTest(schema, modules);
    const result = await signUp(t, "  Ada@Example.TEST ");
    expect(result.error).toBeUndefined();
    expect(result.email).toBe("ada@example.test");
    const me = await t.query(api.profiles.me, { sessionToken: result.sessionToken! });
    expect(me).toMatchObject({ name: "Ada", role: "LEARNER", email: "ada@example.test" });

    const stored = await t.run((ctx) => ctx.db.query("authAccounts").first());
    expect(stored?.passwordHash.startsWith("scrypt$")).toBe(true);
  });

  test("an email can only be registered once, and short passwords are refused", async () => {
    const t = convexTest(schema, modules);
    await signUp(t);
    expect((await signUp(t)).error).toMatch(/already exists/);
    expect((await signUp(t, "new@example.test", "short")).error).toMatch(/at least 8/);
  });

  test("log in checks the password and issues a fresh session", async () => {
    const t = convexTest(schema, modules);
    await signUp(t);
    expect((await t.action(api.authActions.signIn, { email: "ada@example.test", password: "wrong password" })).error)
      .toBe("Incorrect email or password.");
    expect((await t.action(api.authActions.signIn, { email: "nobody@example.test", password: "correct horse" })).error)
      .toBe("Incorrect email or password.");
    const ok = await t.action(api.authActions.signIn, { email: "ADA@example.test", password: "correct horse" });
    expect(await t.query(api.profiles.me, { sessionToken: ok.sessionToken! })).not.toBeNull();
  });

  test("old SHA-256 password hashes still work and are upgraded to scrypt", async () => {
    const t = convexTest(schema, modules);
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
    const t = convexTest(schema, modules);
    await signUp(t);
    await t.run(async (ctx) => {
      const profile = await ctx.db.query("profiles").first();
      await ctx.db.patch(profile!._id, { status: "banned" });
    });
    expect((await t.action(api.authActions.signIn, { email: "ada@example.test", password: "correct horse" })).error)
      .toMatch(/suspended/);
  });

  test("paused sign-ups and logins are enforced on the server, with admins still able to log in", async () => {
    const t = convexTest(schema, modules);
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
    const t = convexTest(schema, modules);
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
    const t = convexTest(schema, modules);
    await signUp(t);
    const result = await t.action(api.authActions.changePassword, {
      sessionToken: "z".repeat(43), currentPassword: "correct horse", newPassword: "attacker password",
    });
    expect(result).toEqual({ ok: false, error: "Your session has ended. Log in again." });
  });
});
