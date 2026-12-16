import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { userPlaybooksDir } from "../store/paths";

export type PlaybookId = "easyjet" | "wizzair" | "ryanair" | "vueling" | "swiss-lufthansa" | "generic";

const ALIASES: Record<string, PlaybookId> = {
  u2: "easyjet", ezy: "easyjet", ds: "easyjet", ec: "easyjet", easyjet: "easyjet",
  w6: "wizzair", w4: "wizzair", w9: "wizzair", wzz: "wizzair", wizz: "wizzair", wizzair: "wizzair", "wizz-air": "wizzair",
  fr: "ryanair", rk: "ryanair", ryr: "ryanair", ryanair: "ryanair",
  vy: "vueling", vlg: "vueling", vueling: "vueling",
  lx: "swiss-lufthansa", lh: "swiss-lufthansa", swiss: "swiss-lufthansa", lufthansa: "swiss-lufthansa",
  "swiss-lufthansa": "swiss-lufthansa",
  generic: "generic",
};

/** Maps an airline code or name ("U2", "easyJet", "wizz air") to a playbook id; unknown -> generic. */
export function playbookIdFor(airline: string): PlaybookId {
  const key = airline.trim().toLowerCase().replace(/\s+/g, "-");
  return ALIASES[key] ?? ALIASES[key.replace(/-/g, "")] ?? "generic";
}

/** The bundled playbooks/ directory, found by walking up from this module (works from src/ and dist/). */
export function bundledPlaybooksDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.CHECKIN_PILOT_PLAYBOOKS) return env.CHECKIN_PILOT_PLAYBOOKS;
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    const candidate = join(dir, "playbooks");
    if (existsSync(join(candidate, "generic.md"))) return candidate;
    dir = dirname(dir);
  }
  throw new Error("Could not find the bundled playbooks/ directory");
}

export interface Playbook {
  id: string;
  path: string;
  meta: Record<string, string>;
  markdown: string;
}

function parseFrontmatter(md: string): Record<string, string> {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md);
  const meta: Record<string, string> = {};
  if (!m) return meta;
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]!] = kv[2]!.replace(/^["']|["']$/g, "");
  }
  return meta;
}

/**
 * Loads a playbook. A file with the same name in <home>/playbooks/ overrides
 * the bundled one, so users can keep local fixes without forking.
 */
export function loadPlaybook(airline: string, home: string, env: NodeJS.ProcessEnv = process.env): Playbook {
  const id = playbookIdFor(airline);
  for (const dir of [userPlaybooksDir(home), bundledPlaybooksDir(env)]) {
    const path = join(dir, `${id}.md`);
    if (existsSync(path)) {
      const markdown = readFileSync(path, "utf8");
      return { id, path, meta: parseFrontmatter(markdown), markdown };
    }
  }
  throw new Error(`No playbook found for "${airline}"`);
}

export function listPlaybooks(env: NodeJS.ProcessEnv = process.env): string[] {
  return readdirSync(bundledPlaybooksDir(env))
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.replace(/\.md$/, ""))
    .sort();
}
