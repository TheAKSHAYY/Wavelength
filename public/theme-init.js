/* global localStorage, document */
// Apply the saved theme before first paint, including when inline scripts are disabled.
try {
  var saved = localStorage.getItem("wavelength_theme");
  var theme = saved === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? "#f4efe7" : "#111110");
} catch {
  // Keep the default dark theme if browser storage is unavailable.
}
