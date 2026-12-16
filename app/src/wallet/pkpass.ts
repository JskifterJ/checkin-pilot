import { createHash, randomUUID } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { DateTime } from "luxon";
import { zipSync } from "fflate";
import { PKPass } from "passkit-generator";
import { decodeBcbp } from "./bcbp";
import type { WalletConfig } from "./config";
import { createDevCertificates } from "./devCerts";

export interface BoardingPassInput {
  /** The airline's BCBP string, copied byte-for-byte from its boarding pass. */
  bcbp: string;
  passengerDisplayName: string;
  /** Marketing flight number for display, e.g. "U2 1418". */
  flightNo: string;
  airlineName: string;
  from: string;
  to: string;
  fromName?: string;
  toName?: string;
  departureLocal: string;
  departureTz: string;
  seat?: string;
  gate?: string;
  boardingTimeLocal?: string;
  serialNumber?: string;
}

/** Builds pass.json for a boardingPass / PKTransitTypeAir pass. Pure; no signing. */
export function buildBoardingPassJson(input: BoardingPassInput, config: WalletConfig): Record<string, unknown> {
  const decoded = decodeBcbp(input.bcbp); // throws if the barcode is not valid BCBP
  const leg = decoded.legs[0]!;
  if (leg.from !== input.from || leg.to !== input.to) {
    throw new Error(`BCBP route ${leg.from}-${leg.to} does not match flight ${input.from}-${input.to}`);
  }
  if (!/^[\x20-\x7E]*$/.test(input.bcbp)) throw new Error("BCBP must be printable ASCII");

  const dep = DateTime.fromISO(input.departureLocal, { zone: input.departureTz });
  if (!dep.isValid) throw new Error(`Invalid departure ${input.departureLocal} ${input.departureTz}`);

  const seat = input.seat ?? leg.seat;
  const barcode = {
    format: "PKBarcodeFormatPDF417",
    message: input.bcbp,
    messageEncoding: "iso-8859-1",
    altText: `${leg.pnr} ${input.flightNo}`,
  };

  return {
    formatVersion: 1,
    passTypeIdentifier: config.passTypeIdentifier,
    teamIdentifier: config.teamIdentifier,
    organizationName: config.organizationName,
    serialNumber: input.serialNumber ?? randomUUID(),
    description: `Boarding pass ${input.flightNo} ${input.from}-${input.to}`,
    // Neutral styling on purpose: never imitate the airline's own pass (research.md §3.4 rule 4).
    foregroundColor: "rgb(255, 255, 255)",
    backgroundColor: "rgb(28, 37, 54)",
    labelColor: "rgb(170, 186, 210)",
    relevantDate: dep.toISO(),
    expirationDate: dep.plus({ hours: 24 }).toISO(),
    barcodes: [barcode],
    barcode, // legacy key for iOS < 9
    boardingPass: {
      transitType: "PKTransitTypeAir",
      headerFields: [
        { key: "flight", label: "FLIGHT", value: input.flightNo },
        ...(input.gate ? [{ key: "gate", label: "GATE", value: input.gate, changeMessage: "Gate changed to %@" }] : []),
      ],
      primaryFields: [
        { key: "origin", label: input.fromName ?? "FROM", value: input.from },
        { key: "destination", label: input.toName ?? "TO", value: input.to },
      ],
      secondaryFields: [
        { key: "passenger", label: "PASSENGER", value: input.passengerDisplayName },
        { key: "pnr", label: "BOOKING", value: leg.pnr },
      ],
      auxiliaryFields: [
        { key: "date", label: "DEPARTS", value: dep.toISO(), dateStyle: "PKDateStyleMedium", timeStyle: "PKDateStyleShort", ignoresTimeZone: true },
        ...(input.boardingTimeLocal ? [{ key: "boarding", label: "BOARDING", value: input.boardingTimeLocal }] : []),
        ...(seat ? [{ key: "seat", label: "SEAT", value: seat }] : []),
      ],
      backFields: [
        {
          key: "disclaimer",
          label: "Important",
          value:
            `Convenience copy created by ${config.organizationName}, not issued by ${input.airlineName}. ` +
            `Keep the airline's own boarding pass (app or PDF) as your primary document.`,
        },
      ],
    },
  };
}

/** Minimal solid-colour PNG, used as a placeholder icon until the founder supplies artwork. */
export function placeholderPng(size: number, rgb: [number, number, number] = [28, 37, 54]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => rgb).flat())]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export function defaultImages(): Record<string, Buffer> {
  return {
    "icon.png": placeholderPng(29),
    "icon@2x.png": placeholderPng(58),
    "icon@3x.png": placeholderPng(87),
  };
}

export type PkpassMode = "signed" | "dev-signed";

/**
 * Produces a signed .pkpass with passkit-generator.
 *  - With `config.certificates` (real Apple Pass Type ID cert): installable on iPhone.
 *  - Without, and `allowDevCertificates: true`: signed with throw-away self-signed
 *    certs. Structurally valid, iOS rejects it. For tests and local previews only.
 */
export function generatePkpass(
  passJson: Record<string, unknown>,
  config: WalletConfig,
  opts: { images?: Record<string, Buffer>; allowDevCertificates?: boolean } = {},
): { buffer: Buffer; mode: PkpassMode } {
  let certificates = config.certificates;
  let mode: PkpassMode = "signed";
  if (!certificates) {
    if (!opts.allowDevCertificates) {
      throw new Error("No Apple Pass Type ID certificate configured (see app/README.md > Apple Wallet setup)");
    }
    certificates = createDevCertificates(config.passTypeIdentifier, config.teamIdentifier);
    mode = "dev-signed";
  }
  const files: Record<string, Buffer> = {
    ...(opts.images ?? defaultImages()),
    "pass.json": Buffer.from(JSON.stringify(passJson)),
  };
  const pass = new PKPass(files, certificates);
  return { buffer: pass.getAsBuffer(), mode };
}

/**
 * Unsigned bundle: pass.json + images + manifest.json, no `signature` file.
 * Useful to inspect contents or for a signing step that runs elsewhere
 * (e.g. an HSM/KMS). Wallet will not open it as-is.
 */
export function buildUnsignedPkpass(passJson: Record<string, unknown>, images: Record<string, Buffer> = defaultImages()): Buffer {
  const files: Record<string, Uint8Array> = { ...images, "pass.json": Buffer.from(JSON.stringify(passJson, null, 2)) };
  const manifest: Record<string, string> = {};
  for (const [name, data] of Object.entries(files)) manifest[name] = createHash("sha1").update(data).digest("hex");
  files["manifest.json"] = Buffer.from(JSON.stringify(manifest, null, 2));
  return Buffer.from(zipSync(files));
}
