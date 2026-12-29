import express from "express";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, it, vi } from "vitest";
import diagnostics from "../routes/diagnostics.js";

it("logs only known event labels and rejects extra fields or arbitrary error text", async () => {
  const app = express();
  app.use(express.json(), diagnostics);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  async function post(body: object) {
    const r = await fetch("http://127.0.0.1:" + (server.address() as AddressInfo).port, {
      method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body),
    });
    return r.status;
  }
  try {
    expect(await post({ event:"client_error", message:"private" })).toBe(400);
    expect(await post({ event:"private" })).toBe(400);
    expect(await post({ event:"client_error" })).toBe(204);
    expect(await post({ event:"plan_started" })).toBe(204);
    expect(warn.mock.calls).toEqual([[JSON.stringify({type:"studio_event",event:"client_error"})]]);
    expect(info.mock.calls).toEqual([[JSON.stringify({type:"studio_event",event:"plan_started"})]]);
  } finally {
    server.close();
    info.mockRestore();
    warn.mockRestore();
  }
});
