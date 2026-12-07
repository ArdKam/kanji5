(() => {
  "use strict";
  let isFramed = false;
  try {
    isFramed = window.self !== window.top;
  } catch {
    isFramed = true;
  }
  if (!isFramed || !document.documentElement || !document.body) return;

  // Defense in depth for the current static host: hide all application content
  // before the React/runtime scripts can mount when the page is embedded.
  // This is not a substitute for X-Frame-Options or CSP frame-ancestors.
  document.documentElement.classList.add("kanji5-is-framed");

  const guard = document.createElement("main");
  guard.id = "kanji5-frame-guard";
  guard.setAttribute("role", "alert");
  guard.setAttribute("aria-live", "assertive");

  const title = document.createElement("h1");
  title.textContent = "Open Rinemi directly";

  const message = document.createElement("p");
  message.textContent = "Rinemi does not run inside embedded frames. Open the site in its own browser tab.";

  const persian = document.createElement("p");
  persian.lang = "fa";
  persian.dir = "rtl";
  persian.textContent = "رینمی در پنجره‌های جاسازی‌شده اجرا نمی‌شود. سایت را مستقیماً در یک زبانهٔ مرورگر باز کنید.";

  guard.append(title, message, persian);
  document.body.prepend(guard);
})();
