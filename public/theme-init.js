/* global localStorage, document */
// Apply the saved theme before first paint, including when inline scripts are disabled.
try {
  if (localStorage.getItem("wavelength_theme") === "light") {
    document.documentElement.setAttribute("data-theme", "light");
  }
} catch {
  // Keep the default dark theme if browser storage is unavailable.
}
