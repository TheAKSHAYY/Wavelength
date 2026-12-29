/** Public, read-only release smoke test. Never send a session or log response bodies. */
import assert from "node:assert/strict";

const origin = "https://wavelenngth.vercel.app";
const checks = [
  ["/", 200, async r => {
    assert.match(r.headers.get("strict-transport-security") || "", /max-age=[1-9]/);
    const html = await r.text();
    assert.match(html, /Wavelength/);
    assert.match(html, /assets\/index-[\w-]+\.js/);
  }],
  ["/api/health", 200, async r => {
    const data = await r.json();
    assert.ok(data.ok && data.persistence === "neon");
  }],
  ["/api/auth/session", 200, async r => {
    const data = await r.json();
    assert.ok(data.authenticated === false && data.user === null);
  }],
  ["/api/state", 401],
  ["/workflow", 200],
  ["/privacy", 200],
  ["/terms", 200],
  ["/robots.txt", 200, async r => assert.ok((await r.text()).includes(origin + "/sitemap.xml"))],
  ["/sitemap.xml", 200, async r => assert.ok((await r.text()).includes(origin + "/"))],
];
for (const [path, expected, verify] of checks) {
  const start = Date.now();
  try {
    const response = await fetch(origin + path, { redirect: "error", signal: globalThis.AbortSignal.timeout(15000) });
    assert.equal(response.status, expected);
    if (verify) await verify(response);
    else await response.body?.cancel();
    console.log("PASS", path, response.status, Date.now() - start, "ms");
  } catch (error) {
    console.error("FAIL", path, error.cause?.code || error.name);
    process.exitCode = 1;
  }
}
