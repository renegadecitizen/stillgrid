/**
 * Replaces the old `landing-routes.test.ts`.
 *
 * The Express route table was code, so it could be unit-tested directly. It is
 * now static host config (`public/_redirects`), which nothing typechecks — a
 * typo there is a 404 in production and nowhere else. These tests read the
 * actual file and check that every URL the site publishes still resolves to a
 * file that exists.
 */

import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const WEB = process.cwd();
const redirects = readFileSync(resolve(WEB, "public/_redirects"), "utf8");
const headers = readFileSync(resolve(WEB, "public/_headers"), "utf8");

/** Parse `_redirects` into [from, to, status] triples, ignoring comments. */
function rules(): Array<[string, string, string]> {
  return redirects
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"))
    .map((l) => l.split(/\s+/) as [string, string, string]);
}

describe("_redirects", () => {
  it("301s every legacy /learn/* URL to its canonical /learn-* page", () => {
    const learn = rules().filter(([from]) => from.startsWith("/learn/"));
    expect(learn.length).toBe(7);

    for (const [from, to, status] of learn) {
      // Not a 200 rewrite: Pages turns a rewrite to x.html into a 308 to /x,
      // which looped against the page's canonical. See the note in _redirects.
      expect(status, `${from} should be a permanent redirect`).toBe("301");
      expect(to).toBe(from.replace("/learn/", "/learn-"));
      expect(existsSync(resolve(WEB, `${to.slice(1)}.html`)), `${to}.html missing`).toBe(true);
    }
  });

  it("no published page declares a redirecting URL as canonical", () => {
    for (const slug of ["core", "advanced", "variants", "xy-wing", "swordfish", "coloring", "forcing-chains"]) {
      const html = readFileSync(resolve(WEB, `learn-${slug}.html`), "utf8");
      expect(html).toContain(`rel="canonical" href="https://stillgrid.app/learn-${slug}"`);
    }
    const sitemap = readFileSync(resolve(WEB, "public/sitemap.xml"), "utf8");
    expect(sitemap).not.toMatch(/stillgrid\.app\/learn\//);
  });

  it("covers exactly the learn subpages the old server routed", () => {
    const froms = rules()
      .map(([from]) => from)
      .filter((f) => f.startsWith("/learn/"));
    expect(froms.sort()).toEqual(
      [
        "/learn/advanced",
        "/learn/coloring",
        "/learn/core",
        "/learn/forcing-chains",
        "/learn/swordfish",
        "/learn/variants",
        "/learn/xy-wing",
      ].sort(),
    );
  });

  it("retires the API with a 410 rather than a soft 404", () => {
    const api = rules().find(([from]) => from.startsWith("/api"));
    expect(api?.[2]).toBe("410");
  });
});

describe("landing pages", () => {
  // These resolve by filename on the host, so there is no rule to check —
  // only that the files are actually there.
  const LANDING = [
    "classic",
    "killer",
    "jigsaw",
    "xsudoku",
    "sudoku-16x16",
    "privacy",
    "evil-sudoku",
  ];

  it("all exist as prerendered HTML in public/", () => {
    for (const slug of LANDING) {
      expect(existsSync(resolve(WEB, `public/${slug}.html`)), `${slug}.html missing`).toBe(
        true,
      );
    }
  });

  it("the Vite-built tool pages exist as entry HTML", () => {
    for (const slug of ["learn", "grade", "killer-sudoku-calculator"]) {
      expect(existsSync(resolve(WEB, `${slug}.html`)), `${slug}.html missing`).toBe(true);
    }
  });

  it("has a 404 page for the host to fall back to", () => {
    expect(existsSync(resolve(WEB, "public/404.html"))).toBe(true);
  });
});

describe("play CTAs", () => {
  it("never let crawlers follow an SPA entry-param link", () => {
    const pages = [
      "learn-coloring.html",
      "learn-forcing-chains.html",
      "learn-swordfish.html",
      "learn-xy-wing.html",
      "public/evil-sudoku.html",
      "public/sudoku-16x16.html",
    ];
    for (const page of pages) {
      const html = readFileSync(resolve(WEB, page), "utf8");
      for (const a of html.match(/<a [^>]*href="\/\?(d|v)=[^>]*>/g) ?? []) {
        expect(a, page).toContain('rel="nofollow"');
      }
    }
  });
});

describe("_headers", () => {
  it("caches hashed assets immutably", () => {
    expect(headers).toMatch(/\/assets\/\*/);
    expect(headers).toMatch(/immutable/);
  });

  it("keeps the service worker uncacheable", () => {
    // A pinned service worker would serve stale assets indefinitely, including
    // a stale engine.
    const swBlock = headers.slice(headers.indexOf("/sw.js"));
    expect(swBlock).toMatch(/no-store/);
  });
});
