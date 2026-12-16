// Bundles the CLI (and library entry) into dist/ with esbuild; dependencies stay external.
import { build } from "esbuild";
import { chmodSync } from "node:fs";

const common = { bundle: true, platform: "node", format: "esm", target: "node22", packages: "external", sourcemap: true, logLevel: "info" };
await build({ ...common, entryPoints: ["src/cli/bin.ts"], outfile: "dist/cli.js", banner: { js: "#!/usr/bin/env node" } });
await build({ ...common, entryPoints: ["src/index.ts"], outfile: "dist/index.js" });
chmodSync("dist/cli.js", 0o755);
