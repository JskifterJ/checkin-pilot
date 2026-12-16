import { readFileSync } from "node:fs";

/**
 * Wallet signing configuration, read from the environment.
 *
 *   PASS_TYPE_IDENTIFIER   e.g. pass.app.checkinpilot.boarding  (Apple Developer > Identifiers > Pass Type IDs)
 *   APPLE_TEAM_ID          10-char Team ID shown in Apple Developer > Membership
 *   PASS_SIGNER_CERT_PATH  PEM of the Pass Type ID certificate (exported from the .p12)
 *   PASS_SIGNER_KEY_PATH   PEM of its private key (may be encrypted)
 *   PASS_SIGNER_KEY_PASSPHRASE  passphrase for the key, if encrypted
 *   APPLE_WWDR_CERT_PATH   PEM of Apple's WWDR intermediate certificate (G4)
 *   PASS_ORGANIZATION_NAME optional, defaults to "Checkin Pilot"
 *
 * Instead of *_PATH you may set PASS_SIGNER_CERT_PEM / PASS_SIGNER_KEY_PEM /
 * APPLE_WWDR_CERT_PEM with the PEM text (useful on Vercel, no filesystem).
 */
export interface WalletConfig {
  passTypeIdentifier: string;
  teamIdentifier: string;
  organizationName: string;
  certificates?: {
    wwdr: string;
    signerCert: string;
    signerKey: string;
    signerKeyPassphrase?: string;
  };
}

export const DEV_PASS_TYPE_IDENTIFIER = "pass.dev.checkinpilot.unsigned";
export const DEV_TEAM_ID = "DEVTEAM000";

function pem(env: NodeJS.ProcessEnv, name: string): string | undefined {
  const inline = env[`${name}_PEM`];
  if (inline) return inline.replace(/\\n/g, "\n");
  const path = env[`${name}_PATH`];
  return path ? readFileSync(path, "utf8") : undefined;
}

/**
 * Returns a production config when every signing value is present, otherwise
 * a dev config without certificates (callers then use the dev/unsigned path).
 * A partial configuration is an error, so a typo cannot silently ship unsigned passes.
 */
export function loadWalletConfig(env: NodeJS.ProcessEnv = process.env): WalletConfig {
  const organizationName = env.PASS_ORGANIZATION_NAME || "Checkin Pilot";
  const passTypeIdentifier = env.PASS_TYPE_IDENTIFIER;
  const teamIdentifier = env.APPLE_TEAM_ID;
  const signerCert = pem(env, "PASS_SIGNER_CERT");
  const signerKey = pem(env, "PASS_SIGNER_KEY");
  const wwdr = pem(env, "APPLE_WWDR_CERT");

  const values = { passTypeIdentifier, teamIdentifier, signerCert, signerKey, wwdr };
  const present = Object.entries(values).filter(([, v]) => v);
  if (present.length === 0) {
    return { passTypeIdentifier: DEV_PASS_TYPE_IDENTIFIER, teamIdentifier: DEV_TEAM_ID, organizationName };
  }
  const missing = Object.entries(values).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw new Error(`Incomplete Wallet signing config, missing: ${missing.join(", ")}`);

  return {
    passTypeIdentifier: passTypeIdentifier!,
    teamIdentifier: teamIdentifier!,
    organizationName,
    certificates: {
      wwdr: wwdr!,
      signerCert: signerCert!,
      signerKey: signerKey!,
      signerKeyPassphrase: env.PASS_SIGNER_KEY_PASSPHRASE || undefined,
    },
  };
}
