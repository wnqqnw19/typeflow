import { cp, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const standaloneRoot = resolve(projectRoot, ".next", "standalone");
const staticSource = resolve(projectRoot, ".next", "static");
const staticTarget = resolve(standaloneRoot, ".next", "static");
const publicSource = resolve(projectRoot, "public");
const publicTarget = resolve(standaloneRoot, "public");

if (!existsSync(standaloneRoot)) {
  throw new Error("Next.js standalone output is missing. Run the production build first.");
}

await rm(staticTarget, { recursive: true, force: true });
await mkdir(resolve(standaloneRoot, ".next"), { recursive: true });
await cp(staticSource, staticTarget, { recursive: true });

if (existsSync(publicSource)) {
  await rm(publicTarget, { recursive: true, force: true });
  await cp(publicSource, publicTarget, { recursive: true });
}

console.log("Desktop server assets are ready.");
