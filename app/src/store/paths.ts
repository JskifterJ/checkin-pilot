import { homedir } from "node:os";
import { join, resolve } from "node:path";

/** Data directory: $CHECKIN_PILOT_HOME, else ~/.checkin-pilot. */
export function resolveHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.CHECKIN_PILOT_HOME ? resolve(env.CHECKIN_PILOT_HOME) : join(homedir(), ".checkin-pilot");
}

export const storeFile = (home: string) => join(home, "store.json");
export const keyFile = (home: string) => join(home, "key");
export const lockFile = (home: string) => join(home, "store.lock");
export const passesDir = (home: string) => join(home, "passes");
export const userPlaybooksDir = (home: string) => join(home, "playbooks");
