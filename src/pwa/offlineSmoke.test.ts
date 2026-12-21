// @vitest-environment node
//
// This suite drives a real Vite production build (which runs esbuild). esbuild
// requires a genuine Node environment, so override the project-wide jsdom
// default for this file only.
/**
 * PWA offline smoke test (task 16).
 *
 * Verifies that a production build emits the two artifacts a Progressive Web
 * App needs to be installable and to run offline, and that the app shell is
 * precached so it can load from cache with no network connection:
 *
 *  - a web app manifest (`manifest.webmanifest`) — Requirement 1.2
 *  - a service worker (`sw.js`) — Requirement 1.2
 *  - a Workbox precache manifest inside the service worker that lists the
 *    shell assets (`index.html` plus the hashed JS/CSS bundles) and a
 *    navigation fallback bound to `index.html`, which is what lets the shell
 *    load from cache offline — Requirement 1.3
 *
 * Rather than inspect a stale `dist/`, the test drives a real production build
 * via Vite's programmatic API into a throwaway output directory, so it fails if
 * the `vite-plugin-pwa` configuration ever stops producing these files.
 *
 * Requirements: 1.2, 1.3
 */

import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "vite";

/** Repo root: this file lives at <root>/src/pwa/offlineSmoke.test.ts. */
const projectRoot = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Building the app (bundle + PWA assets) is the slow part. Do it once for the
 * whole suite and assert against the emitted files.
 */
let outDir: string;

/** Raw text of the emitted service worker (`sw.js`). */
let serviceWorker: string;

beforeAll(async () => {
  outDir = mkdtempSync(join(tmpdir(), "pwa-smoke-"));

  await build({
    root: projectRoot,
    // Keep the smoke build quiet and self-contained.
    logLevel: "silent",
    build: {
      outDir,
      // outDir is outside the project root (a temp dir); allow it explicitly.
      emptyOutDir: true,
    },
  });

  const swPath = join(outDir, "sw.js");
  // Read eagerly so an individual assertion failure points at the real cause.
  serviceWorker = existsSync(swPath) ? readFileSync(swPath, "utf8") : "";
}, 120_000);

afterAll(() => {
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

describe("PWA offline smoke test", () => {
  it("emits a web app manifest (Requirement 1.2)", () => {
    const manifestPath = join(outDir, "manifest.webmanifest");
    expect(existsSync(manifestPath), "manifest.webmanifest should be emitted").toBe(true);

    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      name?: string;
      start_url?: string;
      display?: string;
      icons?: unknown[];
    };
    // A valid, installable manifest needs at least a name, a start URL, a
    // standalone-capable display mode, and at least one icon.
    expect(manifest.name).toBeTruthy();
    expect(manifest.start_url).toBeTruthy();
    expect(manifest.display).toBe("standalone");
    expect(Array.isArray(manifest.icons) && manifest.icons.length).toBeGreaterThan(0);
  });

  it("emits a service worker (Requirement 1.2)", () => {
    expect(existsSync(join(outDir, "sw.js")), "sw.js should be emitted").toBe(true);
    expect(serviceWorker.length).toBeGreaterThan(0);
    // The generated worker claims clients and installs a precache, i.e. it is a
    // real Workbox service worker rather than an empty stub.
    expect(serviceWorker).toContain("precacheAndRoute");
  });

  it("precaches the app shell so it loads from cache offline (Requirement 1.3)", () => {
    // The shell HTML is precached, and navigations fall back to it when
    // offline. Together these let the app load with no network.
    expect(serviceWorker).toContain("index.html");
    expect(serviceWorker).toContain("createHandlerBoundToURL");

    // The built bundle (JS + CSS) must also be precached, otherwise the shell
    // would load but the app itself would not run offline.
    expect(serviceWorker).toMatch(/assets\/index-[^"']+\.js/);
    expect(serviceWorker).toMatch(/assets\/index-[^"']+\.css/);

    // And the manifest itself is part of the precache (installability offline).
    expect(serviceWorker).toContain("manifest.webmanifest");
  });
});
