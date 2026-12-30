import { readFile, writeFile, readdir, mkdir, access } from "node:fs/promises";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const output = process.argv[2];
async function readLessonData(name) {
  const source = await readFile(`src/features/recorder/data/${name}.ts`, "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
}
const { RECORDER_POSE_SOURCES } = await readLessonData("poseAssets");
const { ALL_NOTE_IDS } = await readLessonData("noteMeta");
const urls = new Set(["/", "/3d.html", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png", "/icon-512.png", ...RECORDER_POSE_SOURCES]);
for (const route of ["2d", "compare", "quiz", "basics"]) {
  try { await access(`app/${route}/page.tsx`); urls.add(`/${route}`); } catch { /* Added in its own phase. */ }
}
async function collectAssets(directory, prefix = "") {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const relative = `${prefix}/${item.name}`;
    if (item.isDirectory()) await collectAssets(join(directory, item.name), relative);
    // The initial 3D load can finish before this worker controls the page.
    // Both soprano systems and their posters must be usable when switching
    // from an offline 2D lesson. The other three instruments cache on demand.
    else if (/^\/recorder-3d\/hands3d\/data\/(?:(?:soprano|german)\/)?[^/]+$/.test(relative)) urls.add(relative);
    else if (/^\/recorder-3d\/poses\/(soprano|german)\/[^/]+\.webp$/.test(relative)) urls.add(relative);
    // The app uses system fonts. Vinext may emit stale, unused font-cache files.
    else if (/\.(?:js|css)$/.test(item.name) && !/^\/sw(?:\.template)?\.js$/.test(relative)) urls.add(relative);
  }
}
if (output) await collectAssets(output);
else await collectAssets("public/recorder-3d", "/recorder-3d");
let revision = "local";
try { revision = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { /* Source archives need no Git installation. */ }
const version = `${revision}-${Date.now()}`;
const template = await readFile("public/sw.template.js", "utf8");
const worker = template.replace("__CACHE_VERSION__", version)
  .replace("__PRECACHE_URLS__", JSON.stringify([...urls].sort(), null, 2))
  .replace("__LEGACY_NOTE_IDS__", JSON.stringify(ALL_NOTE_IDS));
await writeFile("public/sw.js", worker);
if (output) {
  await writeFile(join(output, "sw.js"), worker);
  const target = join(output, ".well-known/assetlinks.json");
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, await readFile("public/.well-known/assetlinks.json"));
}
console.log(`Service worker ${version}: ${urls.size} precached URLs${output ? ` in ${output}` : ""}`);
