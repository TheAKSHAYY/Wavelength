import { expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import type { AddressInfo } from "node:net";

vi.mock("../config.js", async (original) => {
  const module = await original<typeof import("../config.js")>();
  return { ...module, config: { ...module.config, neonUrl: "postgresql://test.invalid/local", cookieSecure: true } };
});

// Exercise the application's SQL against isolated PostgreSQL, with no cloud account.
const db = new PGlite();
vi.mock("@neondatabase/serverless", () => ({
  neon: () => ({
    query: (text: string, args: unknown[] = []) => db.query(text, args).then(result => result.rows),
    transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
  }),
}));

it("persists authenticated workspaces, rejects stale writes and isolates users on Postgres", async () => {
  const { app } = await import("../index.js");
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api";
  let cookie = "";
  async function request(path: string, data?: object, method = data ? "POST" : "GET", status = 200) {
    const response = await fetch(base + path, {
      method, headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(data),
    });
    const body = await response.text();
    expect(response.status, body).toBe(status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    if (path === "/auth/register") {
      const header = response.headers.get("set-cookie");
      for (const flag of ["HttpOnly", "Secure", "SameSite=Lax"]) expect(header).toContain(flag);
    }
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return body && JSON.parse(body);
  }
  try {
    const account = { email: "studio@example.org", name: "Demo", password: crypto.randomUUID() };
    expect(await request("/health")).toEqual({ ok: true, persistence: "neon" });
    await request("/settings/status", undefined, "GET", 401);
    await request("/state", undefined, "GET", 401);
    await request("/auth/register", account, "POST", 201);
    const settings = await request("/settings/status");
    expect(settings.providers).toBeDefined();
    expect(settings).not.toHaveProperty("freellmapiBaseUrl");
    for (const headers of [{ origin: "https://other.invalid" }, { "sec-fetch-site": "cross-site" }]) {
      const blocked = await fetch(base + "/auth/logout", { method: "POST", headers: { ...headers, cookie } });
      expect(blocked.status).toBe(403);
    }
    await request("/auth/profile", { creator_brief: "अपनी आवाज़", tone: "story-driven" }, "PUT");
    const state = { projects: [{ title: "मेरी पहली वीडियो" }] };
    expect((await request("/state", { state, version: 0 }, "PUT")).version).toBe(1);
    await request("/state", { state: {}, version: 0 }, "PUT", 409);
    await request("/state", { state, version: 1 }, "PUT");
    await request("/state", { state: {}, version: 1 }, "PUT", 409);
    await request("/auth/logout", {});
    await request("/auth/register", { ...account, email: "second@example.org" }, "POST", 201);
    expect((await request("/state")).state).toEqual({});
    await request("/auth/logout", {});
    await request("/auth/login", account);
    const meData = await request("/auth/me");
    expect(meData.user.creator_brief).toBe("अपनी आवाज़");
    expect(await request("/state")).toEqual({ state, version: 2 });

    const dump = await db.dumpDataDir();
    const restored = new PGlite({ loadDataDir: dump });
    try {
      const copy = await restored.query("SELECT value, version FROM wavelength.workspaces WHERE user_id=$1", [meData.user.id]);
      expect(copy.rows).toEqual([{ value: state, version: 2 }]);
    } finally {
      await restored.close();
    }

    const { requestWindowDDL, sharedWindow } = await import("../services/requestWindow.js");
    await db.exec(requestWindowDDL);
    const execute = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows;
    const one = sharedWindow("login", execute, "test");
    const two = sharedWindow("login", execute, "test");
    const other = sharedWindow("ai", execute, "test");
    const hits = await Promise.all([one.increment("a"), two.increment("a"), one.increment("a")]);
    expect(hits.map(r => r.totalHits).sort()).toEqual([1, 2, 3]);
    expect((await other.increment("a")).totalHits).toBe(1);
    expect((await two.increment("b")).totalHits).toBe(1);
    await db.exec("UPDATE wavelength.request_windows SET expires_at=now()-interval '10 minutes'");
    expect((await two.increment("a")).totalHits).toBe(1);
    expect((await db.query("SELECT bucket FROM wavelength.request_windows")).rows).toHaveLength(1);

    // Exercise persistent atomic per-user daily AI quota on Neon Postgres schema
    const { incrementAIUsageRequest, addAIUsageTokens, getAIUsageRow } = await import("../db.js");
    const day = new Date().toISOString().slice(0, 10);
    const uid = meData.user.id as string;
    const lim = { textLimit: 2, imageLimit: 1, tokenLimit: 500 };
    expect((await incrementAIUsageRequest(uid, day, "text", lim))?.allowed).toBe(true);
    expect((await incrementAIUsageRequest(uid, day, "text", lim))?.allowed).toBe(true);
    const blockedText = await incrementAIUsageRequest(uid, day, "text", lim);
    expect(blockedText?.allowed).toBe(false);
    expect(blockedText?.exceeded).toBe("text");
    expect((await incrementAIUsageRequest(uid, day, "image", lim))?.allowed).toBe(true);
    const blockedImg = await incrementAIUsageRequest(uid, day, "image", lim);
    expect(blockedImg?.allowed).toBe(false);
    expect(blockedImg?.exceeded).toBe("image");
    await addAIUsageTokens(uid, day, 500);
    const blockedTok = await incrementAIUsageRequest(uid, day, "text", { textLimit: 10, imageLimit: 5, tokenLimit: 500 });
    expect(blockedTok?.allowed).toBe(false);
    expect(blockedTok?.exceeded).toBe("token");
    expect(await getAIUsageRow(uid, day)).toMatchObject({ day, textRequests: 2, imageRequests: 1, tokensUsed: 500 });

    const previousSession = cookie;
    await request("/auth/password", { currentPassword: account.password, newPassword: crypto.randomUUID() }, "PUT");
    await request("/auth/me");
    cookie = previousSession;
    await request("/auth/me", undefined, "GET", 401);
  } finally {
    server.close();
    await db.close();
  }
}, 90000);
