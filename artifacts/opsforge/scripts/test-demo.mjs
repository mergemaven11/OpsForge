/** Execute TS simulator tests using esbuild already installed by Vite.
 * Avoid network installs and keep the public beta test job dependency-locked. */
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const viteRequire = createRequire(import.meta.resolve("vite"));
const { build } = viteRequire("esbuild");
const directory = await mkdtemp(join(tmpdir(), "opsforge-demo-tests-"));
const output = join(directory, "demo.test.mjs");
try {
  await build({
    entryPoints: [resolve("src/lib/static-demo-api.test.ts")],
    outfile: output,
    platform: "node",
    format: "esm",
    target: "node24",
    bundle: true,
    logLevel: "warning",
  });
  const child = spawnSync(process.execPath, ["--test", output], { stdio: "inherit" });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exitCode = child.status || 1;
} finally {
  await rm(directory, { recursive: true, force: true });
}
