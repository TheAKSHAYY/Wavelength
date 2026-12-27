import { expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import type { AddressInfo } from "node:net";

vi.mock("../config.js", async (original) => {
  const module = await original<typeof import("../config.js")>();
  return { ...module, config: { ...module.config, neonUrl: "postgresql://test.invalid/local", cookieSecure: false } };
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
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return body && JSON.parse(body);
  }
  try {
    const account = { email: "studio@example.org", name: "Demo", password: crypto.randomUUID() };
    expect((await request("/health")).persistence).toBe("neon");
    await request("/auth/register", account, "POST", 201);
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
    expect((await request("/auth/me")).user.creator_brief).toBe("अपनी आवाज़");
    expect(await request("/state")).toEqual({ state, version: 2 });
  } finally {
    server.close();
    await db.close();
  }
}, 45000);
