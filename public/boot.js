// Runs before the app: shows the homepage opening screen at once and starts the web fonts without blocking the first paint.
(function () {
  var host = location.hostname;
  if (location.pathname === "/" && !/^(partner|admin)\./.test(host)) document.documentElement.classList.add("tklh-home-boot");
  var fonts = document.getElementById("tklh-web-fonts");
  if (fonts) { var link = document.createElement("link"); link.rel = "stylesheet"; link.href = fonts.href; document.head.appendChild(link); }
})();
