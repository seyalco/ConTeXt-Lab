// vite's `emptyOutDir` wipes web/dist on every build, which removes the
// tracked .gitkeep marker and leaves the working tree dirty after a normal
// build. Recreate it so `git status` stays clean and a fresh checkout keeps a
// web/dist directory for //go:embed.
import { closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "..", "dist");
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
const marker = join(dir, ".gitkeep");
if (!existsSync(marker)) closeSync(openSync(marker, "a"));
