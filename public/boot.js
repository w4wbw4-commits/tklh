// Runs before the app: shows the homepage opening screen at once and starts the web fonts without blocking the first paint.
(function () {
  // Light or dark before the first paint: the saved choice, else the device setting (same rule as src/lib/theme.ts).
  var root = document.documentElement, theme = null;
  try { theme = localStorage.getItem("tklh-theme"); } catch (e) { /* storage blocked */ }
  if (theme !== "dark" && theme !== "light") theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  root.setAttribute("data-theme", theme);
  if (theme === "dark") root.classList.add("dark");
  var host = location.hostname;
  if (location.pathname === "/" && !/^(partner|admin)\./.test(host)) document.documentElement.classList.add("tklh-home-boot");
  var fonts = document.getElementById("tklh-web-fonts");
  if (fonts) { var link = document.createElement("link"); link.rel = "stylesheet"; link.href = fonts.href; document.head.appendChild(link); }
})();
