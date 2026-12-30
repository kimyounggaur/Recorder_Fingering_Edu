import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RECORDER_POSE_SOURCES } from "../data/poseAssets";

const root = process.cwd();

function readPngSize(path: string): { width: number; height: number } {
  const png = readFileSync(join(root, path));
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
  };
}

describe("PWA assets", () => {
  it("includes TWA asset links and every pose in the install cache", () => {
    const links = JSON.parse(readFileSync(join(root, "public/.well-known/assetlinks.json"), "utf8"));
    expect(links[0].target.package_name).toBe("app.vercel.recorder_fingering_edu.twa");
    expect(links[0].target.sha256_cert_fingerprints[0]).toMatch(/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    const sw = readFileSync(join(root, "public/sw.js"), "utf8");
    for (const source of RECORDER_POSE_SOURCES) expect(sw).toContain(source);
    for (const source of ["/2d", "/recorder-3d/app.js", "/recorder-3d/hands3d/data/hand.txt",
      "/recorder-3d/hands3d/data/soprano/rest.txt", "/recorder-3d/hands3d/data/german/rest.txt"]) {
      expect(sw).toContain(source);
    }
    const manifest = JSON.parse(readFileSync(join(root, "public/manifest.webmanifest"), "utf8"));
    expect(manifest.display_override).toEqual(["standalone", "minimal-ui"]);
    expect(manifest.screenshots).toContainEqual(expect.objectContaining({ form_factor: "narrow", sizes: "360x800" }));
    expect(readPngSize("public/screenshots/mobile.png")).toEqual({ width: 360, height: 800 });
  });
  it("ships a valid web app manifest", () => {
    const manifest = JSON.parse(
      readFileSync(join(root, "public/manifest.webmanifest"), "utf8"),
    ) as {
      name?: string;
      start_url?: string;
      scope?: string;
      display?: string;
      launch_handler?: { client_mode?: string };
      icons?: Array<{ src?: string; sizes?: string; type?: string }>;
      shortcuts?: Array<{ name?: string; url?: string }>;
    };

    expect(manifest.name).toBe("리코더 운지법 배우기");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.launch_handler).toEqual({
      client_mode: "focus-existing",
    });
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          src: "/icon-192.png",
          sizes: "192x192",
          type: "image/png",
        }),
        expect.objectContaining({
          src: "/icon-512.png",
          sizes: "512x512",
          type: "image/png",
        }),
        expect.objectContaining({
          src: "/favicon.svg",
          sizes: "any",
          type: "image/svg+xml",
        }),
      ]),
    );
    expect(manifest.shortcuts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ url: "/2d" }),
        expect.objectContaining({ url: "/?bank=low" }),
        expect.objectContaining({ url: "/?bank=high" }),
        expect.objectContaining({ url: "/?bank=chromatic" }),
        expect.objectContaining({ url: "/compare" }),
        expect.objectContaining({ url: "/quiz" }),
        expect.objectContaining({ url: "/basics" }),
      ]),
    );
  });

  it("ships installable PNG icons with manifest-required dimensions", () => {
    expect(readPngSize("public/icon-192.png")).toEqual({
      width: 192,
      height: 192,
    });
    expect(readPngSize("public/icon-512.png")).toEqual({
      width: 512,
      height: 512,
    });
  });

  it("ships a fetch-capable service worker", () => {
    const serviceWorker = readFileSync(join(root, "public/sw.js"), "utf8");

    expect(serviceWorker).toContain("/icon-192.png");
    expect(serviceWorker).toContain("/icon-512.png");
    expect(serviceWorker).toContain('self.addEventListener("install"');
    expect(serviceWorker).toContain('self.addEventListener("activate"');
    expect(serviceWorker).toContain('self.addEventListener("fetch"');
    expect(serviceWorker).toContain("networkFirst(request)");
  });
});
