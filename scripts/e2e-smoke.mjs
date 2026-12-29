import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const REPO_ROOT = process.cwd();
const DIST_DIR = path.join(REPO_ROOT, "dist");
const SERVER_ENTRY = path.join(REPO_ROOT, "server", "dist", "index.js");

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Chrome/Chromium executable not found. Set CHROME_PATH env var.");
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".webm": "video/webm",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
  ".txt": "text/plain",
};

function startBackend(dbPath) {
  return new Promise((resolve, reject) => {
    const probe = http.createServer();
    probe.listen(0, "127.0.0.1", () => {
      const port = probe.address().port;
      probe.close(() => {
        const child = spawn(process.execPath, [SERVER_ENTRY], {
          cwd: REPO_ROOT,
          env: {
            ...process.env,
            NODE_ENV: "development",
            PORT: String(port),
            DATABASE_URL: "",
            SUPABASE_URL: "",
            SUPABASE_SECRET_KEY: "",
            SUPABASE_SERVICE_ROLE_KEY: "",
            GEMINI_API_KEY: "",
            GEMINI_TEXT_API_KEY: "",
            FREELLMAPI_API_KEY: "",
            FREELLMAPI_BASE_URL: "",
            OPENAI_API_KEY: "",
            GROQ_API_KEY: "",
            OPENROUTER_API_KEY: "",
            YOUTUBE_API_KEY: "",
            AI_PROVIDER: "",
            DB_PATH: dbPath,
            JWT_SECRET: "e2e-smoke-local-only-secret-change-me-1234567890",
          },
          stdio: ["ignore", "pipe", "pipe"],
        });
        let started = false;
        child.stdout.on("data", (d) => {
          if (!started && d.toString().includes("running at")) {
            started = true;
            resolve({ child, port });
          }
        });
        child.on("exit", (c) => !started && reject(new Error(`Backend exited ${c}`)));
        setTimeout(() => !started && reject(new Error("Backend startup timeout")), 25000);
      });
    });
  });
}

function startProxy(backendPort) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath.startsWith("/api/")) {
        const headers = { ...req.headers };
        delete headers.origin;
        headers.host = `127.0.0.1:${backendPort}`;
        const p = http.request({ host: "127.0.0.1", port: backendPort, path: req.url, method: req.method, headers }, (pr) => {
          res.writeHead(pr.statusCode || 502, pr.headers);
          pr.pipe(res);
        });
        p.on("error", (e) => { res.writeHead(502); res.end(e.message); });
        req.pipe(p);
        return;
      }
      const safe = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, "");
      let filePath = path.join(DIST_DIR, safe === "/" ? "index.html" : safe);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, "index.html");
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

async function api(baseUrl, route, opts = {}, jar = { v: "" }) {
  const res = await fetch(baseUrl + route, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(jar.v ? { Cookie: jar.v } : {}), ...(opts.headers || {}) },
  });
  const sc = res.headers.get("set-cookie");
  if (sc) jar.v = sc.split(";")[0];
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    return { status: res.status, data: await res.json() };
  }
  return { status: res.status, buf: Buffer.from(await res.arrayBuffer()), ct };
}

function launchChrome(chromePath) {
  return new Promise((resolve, reject) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wl-e2e-"));
    const child = spawn(
      chromePath,
      ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--disable-gpu", "about:blank"],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    let stderr = "";
    let done = false;
    child.stderr.on("data", (d) => {
      stderr += d.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m && !done) {
        done = true;
        resolve({ child, wsUrl: m[1] });
      }
    });
    setTimeout(() => !done && reject(new Error("Chrome launch timeout")), 15000);
  });
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 1;
    this.pending = new Map();
    this.handlers = new Map();
    this.open = new Promise((res, rej) => {
      this.ws.addEventListener("open", res);
      this.ws.addEventListener("error", rej);
    });
    this.ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) {
          rej(new Error(m.error.message));
        } else {
          res(m.result);
        }
      } else if (m.method && this.handlers.has(m.method)) {
        for (const fn of this.handlers.get(m.method)) fn(m.params);
      }
    });
  }
  on(m, fn) {
    if (!this.handlers.has(m)) this.handlers.set(m, []);
    this.handlers.get(m).push(fn);
  }
  async send(method, params = {}, sessionId) {
    await this.open;
    const id = this.id++;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  }
  close() {
    this.ws.close();
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
let failed = 0;
function check(label, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`PASS | ${label}${detail ? " — " + detail : ""}`);
  } else {
    failed += 1;
    console.error(`FAIL | ${label}${detail ? " — " + detail : ""}`);
  }
}

async function main() {
  if (!fs.existsSync(DIST_DIR) || !fs.existsSync(SERVER_ENTRY)) {
    throw new Error("Build artifacts missing. Run `npm run build` before `npm run test:e2e`.");
  }
  const chromePath = findChrome();
  const dbPath = path.join(os.tmpdir(), `wl-e2e-${Date.now()}.db`);
  const backend = await startBackend(dbPath);
  const proxy = await startProxy(backend.port);
  const baseUrl = `http://127.0.0.1:${proxy.port}`;
  let chrome;

  try {
    // 1. Auth session probe vs strict /me
    const unauthSession = await api(baseUrl, "/api/auth/session");
    check("GET /api/auth/session returns 200 logged-out cleanly", unauthSession.status === 200 && unauthSession.data.authenticated === false && unauthSession.data.user === null);

    const unauthMe = await api(baseUrl, "/api/auth/me");
    check("GET /api/auth/me still enforces 401 requireAuth", unauthMe.status === 401);

    // 2. Multi-user isolation + Sharp export + self-serve export/delete
    const jarA = { v: "" };
    const jarB = { v: "" };
    const regA = await api(baseUrl, "/api/auth/register", { method: "POST", body: JSON.stringify({ email: "smoke-a@example.test", password: "Password123!", name: "Ananya" }) }, jarA);
    const regB = await api(baseUrl, "/api/auth/register", { method: "POST", body: JSON.stringify({ email: "smoke-b@example.test", password: "Password123!", name: "Rohan" }) }, jarB);
    check("Two test accounts created", regA.status === 201 && regB.status === 201);

    const seeded = await api(baseUrl, "/api/state", {
      method: "PUT",
      body: JSON.stringify({
        version: 0,
        state: {
          channelSetupDone: true,
          currentProjectId: "p1",
          projects: [{ id: "p1", title: "डोसा तवा टेस्ट", topic: "डोसा", contentType: "Full Video", status: "Draft", language: "Hindi", createdAt: "2026-12-20T00:00:00.000Z", updatedAt: "2026-12-28T10:00:00.000Z", progressPercent: 25 }],
        },
      }),
    }, jarA);
    const original = await api(baseUrl, "/api/state", {}, jarA);
    check("Saved Hindi project can be read back", seeded.status === 200 && original.data.state?.projects?.[0]?.id === "p1");
    const conflict = await api(baseUrl, "/api/state", {
      method: "PUT", body: JSON.stringify({ version: 0, state: { projects: [] } }),
    }, jarA);
    check("Stale workspace write is rejected", conflict.status === 409);
    // Only ever back up the disposable smoke-test SQLite database.
    const { DatabaseSync, backup } = await import("node:sqlite");
    const restoredPath = dbPath + ".restore";
    const source = new DatabaseSync(dbPath, { readOnly: true });
    try {
      await backup(source, restoredPath);
    } finally {
      source.close();
    }
    const restored = await startBackend(restoredPath);
    try {
      const copy = await api("http://127.0.0.1:" + restored.port, "/api/state", {}, jarA);
      check("Restored SQLite copy preserves project and version", copy.status === 200 &&
        copy.data.state?.projects?.[0]?.id === "p1" && JSON.stringify(copy.data) === JSON.stringify(original.data));
    } finally {
      restored.child.kill();
    }
    const bState = await api(baseUrl, "/api/state", {}, jarB);
    check("Account B cannot see Account A projects", (bState.data.state?.projects || []).length === 0);

    const jpg = await api(baseUrl, "/api/export/thumbnail", {
      method: "POST",
      body: JSON.stringify({
        overlayText: "डोसा क्यों चिपका?",
        badgeText: "गाइड",
        template: "split-left",
        theme: "yellow-dark",
      }),
    }, jarA);
    check(
      "Sharp 1280x720 JPEG export succeeds with Hindi text",
      jpg.status === 200 &&
        jpg.data?.width === 1280 &&
        jpg.data?.height === 720 &&
        jpg.data?.format === "jpeg" &&
        String(jpg.data?.imageUrl || "").startsWith("data:image/jpeg;base64,"),
      `status=${jpg.status} size=${jpg.data?.imageUrl?.length || 0}`
    );

    const expB = await api(baseUrl, "/api/auth/export", {}, jarB);
    check("Self-serve account export excludes password_hash", expB.status === 200 && !JSON.stringify(expB.data).includes("password_hash"));

    // 3. Browser checks (zero console errors on public routes + throttled 3G/4G + studio smoke)
    chrome = await launchChrome(chromePath);
    const cdp = new CDP(chrome.wsUrl);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId: sid } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sid);
    await cdp.send("Runtime.enable", {}, sid);
    await cdp.send("Log.enable", {}, sid);
    await cdp.send("Network.enable", {}, sid);

    const events = [];
    cdp.on("Network.responseReceived", p => {
      if (p.response.url === baseUrl + "/api/diagnostics") events.push(p.response.status);
    });
    const consoleErrors = [];
    const failedReqs = [];
    const runtimeExceptions = [];
    cdp.on("Runtime.exceptionThrown", (p) => runtimeExceptions.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text));
    cdp.on("Log.entryAdded", (p) => { if (p.entry?.level === "error") consoleErrors.push(`${p.entry.text} (${p.entry.url})`); });
    cdp.on("Network.responseReceived", (p) => { if (p.response.status >= 400) failedReqs.push(`${p.response.status} ${p.response.url}`); });

    const waitReady = async (timeoutMs = 15000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const res = await cdp.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `Boolean(document.querySelector('h1') && !document.body.innerText.includes('Loading...'))`,
        }, sid).catch(() => ({ result: { value: false } }));
        if (res.result?.value) return true;
        await sleep(200);
      }
      return false;
    };

    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sid);
    for (const r of ["/", "/auth", "/privacy", "/terms"]) {
      await cdp.send("Page.navigate", { url: baseUrl + r }, sid);
      await waitReady();
      await sleep(250);
    }
    check(
      "Public routes have ZERO console errors & ZERO >=400 requests",
      consoleErrors.length === 0 && failedReqs.length === 0,
      `console=${consoleErrors.length} failed=${failedReqs.length}${consoleErrors.length ? " :: " + consoleErrors.join(" | ") : ""}`
    );

    // Throttled Fast 3G & Slow 4G network checks (unauthenticated + authenticated)
    const profiles = [
      { name: "Fast 3G", latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
      { name: "Slow 4G", latency: 70, downloadThroughput: (4 * 1024 * 1024) / 8, uploadThroughput: (3 * 1024 * 1024) / 8 },
    ];
    for (const prof of profiles) {
      await cdp.send("Network.emulateNetworkConditions", { offline: false, ...prof }, sid);
      const t0 = Date.now();
      await cdp.send("Page.navigate", { url: baseUrl + "/" }, sid);
      const ok = await waitReady(35000);
      const ms = Date.now() - t0;
      const textLen = (await cdp.send("Runtime.evaluate", { returnByValue: true, expression: `document.body?.innerText?.trim()?.length || 0` }, sid)).result?.value || 0;
      check(`Landing loads cleanly on ${prof.name}`, ok && textLen > 50, `ok=${ok} textLen=${textLen} ${ms}ms`);
    }
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sid);

    await cdp.send("Page.navigate", { url: baseUrl + "/auth?mode=register" }, sid);
    await waitReady();
    const legal = (await cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `Boolean(document.querySelector('form input[type=checkbox]:required') &&
        document.querySelector('form a[href="/privacy"]') && document.querySelector('form a[href="/terms"]'))`,
    }, sid)).result?.value;
    check("Signup has a required age acknowledgement and both policy links", legal);
    // Login in browser and sweep core studio routes + 320px overflow
    await cdp.send("Page.navigate", { url: baseUrl + "/auth" }, sid);
    await waitReady();
    const loginStatus = (await cdp.send("Runtime.evaluate", {
      awaitPromise: true,
      returnByValue: true,
      expression: `fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'include',body:JSON.stringify({email:'smoke-a@example.test',password:'Password123!'})}).then(r=>r.status)`,
    }, sid)).result?.value;
    check("Browser login succeeds", loginStatus === 200);
    const setupPage = async (selector) => {
      await cdp.send("Page.navigate", { url: baseUrl + "/" }, sid);
      const until = Date.now() + 15000;
      while (Date.now() < until) {
        const result = await cdp.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `location.pathname === "/" && Boolean(document.querySelector(${JSON.stringify(selector)}))`,
        }, sid).catch(() => null);
        if (result?.result?.value) return true;
        await sleep(150);
      }
      return false;
    };
    const freshLogin = await cdp.send("Runtime.evaluate", {
      awaitPromise: true, returnByValue: true,
      expression: `fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'smoke-b@example.test',password:'Password123!'})}).then(r=>r.status)`,
    }, sid);
    check("New account sees channel setup", freshLogin.result?.value === 200 && await setupPage("#setup-question"));
    const skip = await cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {const b = [...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='Skip setup'); b?.click();return !!b;})()`,
    }, sid);
    let stored;
    for(let i=0;i<24;i++){
      await sleep(150);
      stored = (await api(baseUrl, "/api/state", {}, jarB)).data.state;
      if(stored?.channelSetupDone) break;
    }
    check("Skip setup persists without inventing projects", skip.result?.value && stored?.channelSetupDone &&
      !stored?.projects?.length && await setupPage(".studio-home"));
    await cdp.send("Runtime.evaluate", {
      awaitPromise: true,
      expression: `fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'smoke-a@example.test',password:'Password123!'})}).then(r=>r.status)`,
    }, sid);

    const badDel = await api(baseUrl, "/api/auth/account", { method: "DELETE", body: JSON.stringify({ password: "WrongPassword" }) }, jarB);
    const goodDel = await api(baseUrl, "/api/auth/account", { method: "DELETE", body: JSON.stringify({ password: "Password123!" }) }, jarB);
    const afterDelMe = await api(baseUrl, "/api/auth/me", {}, jarB);
    check("Password-confirmed account deletion revokes access", badDel.status === 400 && goodDel.status === 200 && afterDelMe.status === 401);

    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: true }, sid);
    const overflows = [];
    for (const r of ["/", "/workflow", "/packaging", "/script", "/shorts", "/analytics", "/chat"]) {
      await cdp.send("Page.navigate", { url: baseUrl + r }, sid);
      const loaded = await waitReady();
      await sleep(250);
      if (r === "/workflow") {
        const planner = (await cdp.send("Runtime.evaluate", {
          returnByValue: true,
          expression: "Array.from(document.querySelectorAll('.video-plan nav button'), b => b.innerText)",
        }, sid)).result?.value || [];
        check("Five stage planner opens after login", loaded && planner.length === 5 &&
          ["Discover", "Package", "Write", "Produce", "Publish"].every((label, i) => planner[i].includes(label)));
      }
      if (!loaded) overflows.push(r + ": failed to load");
      const ov = (await cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `({ over: document.documentElement.scrollWidth > window.innerWidth + 1, sw: document.documentElement.scrollWidth, iw: window.innerWidth })`,
      }, sid)).result?.value;
      if (ov?.over) overflows.push(`${r}:${ov.sw}>${ov.iw}`);
    }
    check("Core studio routes have zero horizontal overflow at 320px", overflows.length === 0, overflows.join(", "));
    check("No diagnostics without consent", events.length === 0);
    await cdp.send("Page.navigate", { url: baseUrl + "/settings" }, sid);
    await waitReady();
    const toggleDiagnostics = async () => (await cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const label = [...document.querySelectorAll("label")].find(el => el.innerText.includes("Share basic usage"));
        const toggle = label?.querySelector("input");
        toggle?.click();
        return toggle?.checked;
      })()`,
    }, sid)).result?.value;
    const optedIn = await toggleDiagnostics();
    for (let i=0; i<20 && !events.length; i++) await sleep(100);
    check("Settings opt-in sends one accepted event", optedIn && events.length === 1 && events[0] === 204);
    check("Diagnostics can be switched off", (await toggleDiagnostics()) === false);
    check("Zero uncaught browser runtime exceptions", runtimeExceptions.length === 0, runtimeExceptions.join(" | "));

    console.log(`\nE2E Smoke Summary: ${passed}/${passed + failed} passed`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    chrome?.child?.kill();
    proxy.server.close();
    backend.child.kill();
    for (const f of [dbPath, dbPath + ".restore"].flatMap(file => [file, file + "-wal", file + "-shm"])) {
      try { fs.rmSync(f, { force: true }); } catch { /* temp db cleanup */ }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
