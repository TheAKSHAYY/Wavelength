const key = "wavelength:diagnostics:v1";
type EventName = "enabled" | "plan_started" | "plan_export_clicked" | "client_error" |
  "lcp_under_2500" | "lcp_2500_4000" | "lcp_over_4000";

export function enabled() {
  try { return localStorage.getItem(key) === "yes"; } catch { return false; }
}

export function report(event: EventName) {
  if (!enabled()) return;
  void fetch("/api/diagnostics", {
    method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" }, keepalive: true,
    body: JSON.stringify({ event }),
  }).catch(() => { /* Metrics must never interrupt the editor. */ });
}

export function setDiagnostics(on: boolean) {
  try {
    if (on) localStorage.setItem(key, "yes");
    else localStorage.removeItem(key);
    if (on) report("enabled");
  } catch { return false; }
  return enabled();
}

export function observeDiagnostics() {
  let sentError = false;
  const onError = () => {
    if (sentError || !enabled()) return;
    sentError = true;
    report("client_error");
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onError);
  if (!enabled() || document.visibilityState !== "visible" || !window.PerformanceObserver?.supportedEntryTypes?.includes("largest-contentful-paint")) return;
  try {
    let last = 0;
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) last = entry.startTime;
    });
    observer.observe({type: "largest-contentful-paint", buffered: true});
    const finish = () => {
      if (document.visibilityState !== "hidden") return;
      document.removeEventListener("visibilitychange", finish);
      for (const entry of observer.takeRecords()) last = entry.startTime;
      observer.disconnect();
      if (last > 0) report(last < 2500 ? "lcp_under_2500" : last <= 4000 ? "lcp_2500_4000" : "lcp_over_4000");
    };
    document.addEventListener("visibilitychange", finish);
  } catch { /* Performance entries are optional. */ }
}
