/* global self, caches, URL, Response, fetch */

const CACHE_PREFIX = "recorder-fingering-";
const CACHE_NAME = `${CACHE_PREFIX}a12595c-1798619251160`;
const PRECACHE_URLS = [
  "/",
  "/2d",
  "/3d.html",
  "/assets/BasicsApp-C_fRpmmH.js",
  "/assets/CompareApp-Boy038d_.js",
  "/assets/LessonPageShell-Dw3v4KL1.js",
  "/assets/QuizApp-Cupfd53m.js",
  "/assets/RecorderErrorBoundary-BU5L_ffO.js",
  "/assets/RecorderLearningApp-RFwVFjSK.js",
  "/assets/RecorderScene-BlF69YMS.js",
  "/assets/ServiceWorkerRegistration-CWz0ZbYe.js",
  "/assets/StartClassroom-Be2FhsNI.js",
  "/assets/buildInstruction-DoaXYqI8.js",
  "/assets/createLucideIcon-hgQxfVm2.js",
  "/assets/framework-C-kvl5Nm.js",
  "/assets/index-DKWAtYUn.css",
  "/assets/index-eNYy8sdI.js",
  "/assets/layout-segment-context-rAQFsOV8.js",
  "/assets/pause-9hokipVR.js",
  "/assets/rolldown-runtime-hePW80VL.js",
  "/assets/router-orQ92mRR.js",
  "/assets/useCompletionCue-tjAB9AU_.js",
  "/assets/useRecorderAudio-D3_LOhII.js",
  "/assets/useReducedMotion-kFd-9XWC.js",
  "/assets/useShortTone-COjgzCi5.js",
  "/basics",
  "/compare",
  "/favicon.svg",
  "/fingering/poses-focused/as4.png",
  "/fingering/poses-focused/cs4.png",
  "/fingering/poses-focused/d5.png",
  "/fingering/poses-focused/do.png",
  "/fingering/poses-focused/ds4.png",
  "/fingering/poses-focused/e5.png",
  "/fingering/poses-focused/f5-baroque.png",
  "/fingering/poses-focused/f5-german.png",
  "/fingering/poses-focused/fa-baroque.png",
  "/fingering/poses-focused/fa-german.png",
  "/fingering/poses-focused/fs4-baroque.png",
  "/fingering/poses-focused/fs4-german.png",
  "/fingering/poses-focused/g5.png",
  "/fingering/poses-focused/gs4.png",
  "/fingering/poses-focused/high-do.png",
  "/fingering/poses-focused/la.png",
  "/fingering/poses-focused/mi.png",
  "/fingering/poses-focused/re.png",
  "/fingering/poses-focused/si.png",
  "/fingering/poses-focused/sol.png",
  "/icon-192.png",
  "/icon-512.png",
  "/manifest.webmanifest",
  "/quiz",
  "/recorder-3d/app.js",
  "/recorder-3d/audio.js",
  "/recorder-3d/comparison.js",
  "/recorder-3d/guides.js",
  "/recorder-3d/hands3d/data/german/body.txt",
  "/recorder-3d/hands3d/data/german/play.json",
  "/recorder-3d/hands3d/data/german/rest.txt",
  "/recorder-3d/hands3d/data/german/touch.txt",
  "/recorder-3d/hands3d/data/hand.txt",
  "/recorder-3d/hands3d/data/nail_color.webp",
  "/recorder-3d/hands3d/data/nail_normal.webp",
  "/recorder-3d/hands3d/data/skin_color_2k.webp",
  "/recorder-3d/hands3d/data/skin_normal_2k.webp",
  "/recorder-3d/hands3d/data/skin_surface_2k.webp",
  "/recorder-3d/hands3d/data/soprano/body.txt",
  "/recorder-3d/hands3d/data/soprano/play.json",
  "/recorder-3d/hands3d/data/soprano/rest.txt",
  "/recorder-3d/hands3d/data/soprano/touch.txt",
  "/recorder-3d/hands3d/hand.js",
  "/recorder-3d/hands3d/plastic.js",
  "/recorder-3d/hands3d/skin.js",
  "/recorder-3d/hands3d/stage.js",
  "/recorder-3d/hands3d/vendor/controls/OrbitControls.js",
  "/recorder-3d/hands3d/vendor/libs/meshopt_decoder.module.js",
  "/recorder-3d/hands3d/vendor/libs/meshopt_decoder_reference.js",
  "/recorder-3d/hands3d/vendor/three.core.min.js",
  "/recorder-3d/hands3d/vendor/three.module.min.js",
  "/recorder-3d/match.js",
  "/recorder-3d/music.js",
  "/recorder-3d/poses/german/a4.webp",
  "/recorder-3d/poses/german/as4.webp",
  "/recorder-3d/poses/german/b4.webp",
  "/recorder-3d/poses/german/c4.webp",
  "/recorder-3d/poses/german/c5.webp",
  "/recorder-3d/poses/german/cs4.webp",
  "/recorder-3d/poses/german/d4.webp",
  "/recorder-3d/poses/german/d5.webp",
  "/recorder-3d/poses/german/ds4.webp",
  "/recorder-3d/poses/german/e4.webp",
  "/recorder-3d/poses/german/e5.webp",
  "/recorder-3d/poses/german/f4.webp",
  "/recorder-3d/poses/german/f5.webp",
  "/recorder-3d/poses/german/fs4.webp",
  "/recorder-3d/poses/german/g4.webp",
  "/recorder-3d/poses/german/g5.webp",
  "/recorder-3d/poses/german/gs4.webp",
  "/recorder-3d/poses/soprano/a4.webp",
  "/recorder-3d/poses/soprano/a5.webp",
  "/recorder-3d/poses/soprano/as4.webp",
  "/recorder-3d/poses/soprano/as5.webp",
  "/recorder-3d/poses/soprano/b4.webp",
  "/recorder-3d/poses/soprano/b5.webp",
  "/recorder-3d/poses/soprano/c4.webp",
  "/recorder-3d/poses/soprano/c5.webp",
  "/recorder-3d/poses/soprano/c6.webp",
  "/recorder-3d/poses/soprano/cs4.webp",
  "/recorder-3d/poses/soprano/cs5.webp",
  "/recorder-3d/poses/soprano/d4.webp",
  "/recorder-3d/poses/soprano/d5.webp",
  "/recorder-3d/poses/soprano/ds4.webp",
  "/recorder-3d/poses/soprano/ds5.webp",
  "/recorder-3d/poses/soprano/e4.webp",
  "/recorder-3d/poses/soprano/e5.webp",
  "/recorder-3d/poses/soprano/f4.webp",
  "/recorder-3d/poses/soprano/f5.webp",
  "/recorder-3d/poses/soprano/fs4.webp",
  "/recorder-3d/poses/soprano/fs5.webp",
  "/recorder-3d/poses/soprano/g4.webp",
  "/recorder-3d/poses/soprano/g5.webp",
  "/recorder-3d/poses/soprano/gs4.webp",
  "/recorder-3d/poses/soprano/gs5.webp",
  "/recorder-3d/style.css",
  "/recorder-3d/viewer.js"
];
const LEGACY_NOTE_IDS = new Set(["do","re","mi","fa","sol","la","si","highDo","doSharp","reSharp","faSharp","solSharp","laSharp","highRe","highMi","highFa","highSol"]);
const RUNTIME_DESTINATIONS = new Set(["audio", "font", "image", "script", "style"]);

function isDevRuntimePath(pathname) {
  return ["__nextjs", "webpack-hmr", "@vite", "/@id/", "/@fs/", "/node_modules/", "/__vite_ping"].some((part) => pathname.includes(part));
}
async function cacheResponse(cache, request, response) {
  if (response?.status === 200) {
    try { await cache.put(request, response.clone()); } catch { /* A full cache must not block the network response. */ }
  }
}
async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    await cacheResponse(cache, request, response);
    return response;
  } catch {
    const url = new URL(request.url);
    // Mirror the homepage's legacy 2D bookmark redirect without a network round trip.
    if (url.pathname === "/" && (url.searchParams.get("bank") || url.searchParams.get("debug") === "1" || LEGACY_NOTE_IDS.has(url.searchParams.get("note")))) {
      url.pathname = "/2d";
      return Response.redirect(url.href, 307);
    }
    return (await cache.match(request)) || (await cache.match(url.pathname)) || (await cache.match("/")) || Response.error();
  }
}
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  // Same-origin public assets are identical with or without a module Origin header.
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  await cacheResponse(cache, request, response);
  return response;
}
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)));
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || isDevRuntimePath(url.pathname)) return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
  } else if (url.pathname.startsWith("/recorder-3d/") || RUNTIME_DESTINATIONS.has(request.destination) || url.pathname.startsWith("/fingering/poses-focused/") || url.pathname === "/manifest.webmanifest") {
    event.respondWith(cacheFirst(request));
  }
});
