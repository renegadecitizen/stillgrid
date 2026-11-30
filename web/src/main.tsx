import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";

// Entry-param URLs (/?d=…, /?v=…) are the same SPA shell as `/`; Google was
// crawling them from the play CTAs and filing them "Crawled – not indexed".
// Keep them out of the index. The canonical is removed too, because noindex
// plus a canonical to `/` is a conflicting signal Google may apply to `/`.
const entry = new URLSearchParams(window.location.search);
if (entry.has("d") || entry.has("v")) {
  document.querySelector('link[rel="canonical"]')?.remove();
  const robots = document.createElement("meta");
  robots.name = "robots";
  robots.content = "noindex";
  document.head.appendChild(robots);
}

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("missing #root");

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Register the service worker in production only — the Vite dev server has its
// own module pipeline and a SW would cache stale HMR assets. The SW gives us an
// installable, offline-capable app shell (manifest + cached static assets).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
