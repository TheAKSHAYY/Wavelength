import { expect, it, vi } from "vitest";
import { report, setDiagnostics } from "../diagnostics";

it("uses explicit opt-in and sends no credentials, identifiers or page referrer", () => {
  const storage = new Map<string,string>();
  const send = vi.fn(async () => new Response());
  vi.stubGlobal("fetch",send);
  vi.stubGlobal("localStorage", {getItem:storage.get.bind(storage),setItem:storage.set.bind(storage),removeItem:storage.delete.bind(storage)});
  try {
    report("client_error");
    expect(send).not.toHaveBeenCalled();
    expect(setDiagnostics(true)).toBe(true);
    report("plan_started");
    expect(send).toHaveBeenLastCalledWith("/api/diagnostics",expect.objectContaining({
      credentials:"omit",referrerPolicy:"no-referrer",body:JSON.stringify({event:"plan_started"}),
    }));
    expect(setDiagnostics(false)).toBe(false);
    report("client_error");
    expect(send).toHaveBeenCalledTimes(2);
  } finally {vi.unstubAllGlobals();}
});
