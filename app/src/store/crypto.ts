import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { keyFile } from "./paths";

/**
 * Encryption at rest for optional sensitive fields (passport data).
 *
 * Key source, in order:
 *  1. CHECKIN_PILOT_KEY: 32 bytes, base64. Lets you keep the key in the OS
 *     keychain or a password manager and inject it, e.g.
 *     `export CHECKIN_PILOT_KEY=$(security find-generic-password -s checkin-pilot -w)`.
 *  2. <home>/key: created on first use with mode 0600.
 *
 * Trade-off: a key file next to the data protects against the store leaking on
 * its own (backups, sync folders, a pasted store.json) but not against someone
 * who can read your whole home directory. The env/keychain route closes that gap.
 */
export interface EncryptedBlob {
  v: 1;
  alg: "A256GCM";
  iv: string;
  tag: string;
  ct: string;
}

export class KeyPermissionError extends Error {}

export function loadKey(home: string, env: NodeJS.ProcessEnv, opts: { create: boolean }): Buffer | undefined {
  if (env.CHECKIN_PILOT_KEY) {
    const key = Buffer.from(env.CHECKIN_PILOT_KEY, "base64");
    if (key.length !== 32) throw new Error("CHECKIN_PILOT_KEY must be 32 bytes, base64-encoded (openssl rand -base64 32)");
    return key;
  }
  const path = keyFile(home);
  if (existsSync(path)) {
    if (process.platform !== "win32" && (statSync(path).mode & 0o077) !== 0) {
      throw new KeyPermissionError(`Key file ${path} is readable by other users; run: chmod 600 "${path}"`);
    }
    const key = Buffer.from(readFileSync(path, "utf8").trim(), "base64");
    if (key.length !== 32) throw new Error(`Key file ${path} is corrupt (expected 32 bytes, base64)`);
    return key;
  }
  if (!opts.create) return undefined;
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const key = randomBytes(32);
  writeFileSync(path, key.toString("base64") + "\n", { mode: 0o600, flag: "wx" });
  return key;
}

/** AES-256-GCM. `aad` binds the ciphertext to its record (e.g. the booking id). */
export function encryptJson(value: unknown, key: Buffer, aad: string): EncryptedBlob {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { v: 1, alg: "A256GCM", iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), ct: ct.toString("base64") };
}

export function decryptJson<T>(blob: EncryptedBlob, key: Buffer, aad: string): T {
  if (blob.v !== 1 || blob.alg !== "A256GCM") throw new Error("Unsupported encrypted blob");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(blob.iv, "base64"));
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(Buffer.from(blob.tag, "base64"));
  const pt = Buffer.concat([decipher.update(Buffer.from(blob.ct, "base64")), decipher.final()]);
  return JSON.parse(pt.toString("utf8")) as T;
}
