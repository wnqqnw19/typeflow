import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const standaloneRoot = resolve(projectRoot, ".next", "standalone");
const staticSource = resolve(projectRoot, ".next", "static");
const staticTarget = resolve(standaloneRoot, ".next", "static");
const publicSource = resolve(projectRoot, "public");
const publicTarget = resolve(standaloneRoot, "public");
const modulesSource = resolve(standaloneRoot, "node_modules");
const modulesTarget = resolve(standaloneRoot, "server-modules");
const nestedModulesTarget = resolve(modulesTarget, "next", "node_modules");
const serverEntry = resolve(standaloneRoot, "server.js");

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

if (!existsSync(modulesSource)) {
  throw new Error("Next.js standalone server dependencies are missing.");
}

// electron-builder filters nested node_modules directories from extraResources.
// Preserve the traced standalone dependencies under a neutral directory name and
// expose them to the bundled server through NODE_PATH at runtime.
await rm(modulesTarget, { recursive: true, force: true });
await cp(modulesSource, modulesTarget, { recursive: true });

// Packages loaded from Next only search ancestor directories named node_modules.
// Mirror Next's traced sibling dependencies beneath the Next package so normal
// CommonJS resolution continues to work after the root directory is renamed.
await rm(nestedModulesTarget, { recursive: true, force: true });
await mkdir(nestedModulesTarget, { recursive: true });
for (const entry of await readdir(modulesSource)) {
  await cp(
    resolve(modulesSource, entry),
    resolve(nestedModulesTarget, entry),
    { recursive: true },
  );
}
await rm(modulesSource, { recursive: true, force: true });

const originalServer = await readFile(serverEntry, "utf8");
const bundledServer = originalServer
  .replace(
    "const dir = path.join(__dirname)",
    [
      "const Module = require('module')",
      "process.env.NODE_PATH = path.join(__dirname, 'server-modules', 'next', 'node_modules')",
      "Module._initPaths()",
      "",
      "const dir = path.join(__dirname)",
    ].join("\n"),
  )
  .replace(
    "require('next')",
    "require('./server-modules/next/node_modules/next')",
  )
  .replace(
    "require('next/dist/server/lib/start-server')",
    "require('./server-modules/next/node_modules/next/dist/server/lib/start-server')",
  );

if (bundledServer === originalServer) {
  throw new Error("Could not rewrite the standalone server dependency paths.");
}

await writeFile(serverEntry, bundledServer, "utf8");

console.log("Desktop server assets are ready.");
