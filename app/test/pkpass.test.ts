import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { unzipSync } from "fflate";
import forge from "node-forge";
import { buildBoardingPassJson, buildUnsignedPkpass, generatePkpass, type BoardingPassInput } from "../src/wallet/pkpass";
import { DEV_PASS_TYPE_IDENTIFIER, loadWalletConfig } from "../src/wallet/config";
import { createDevCertificates } from "../src/wallet/devCerts";

const BCBP = "M1TESTPERSON/ALEX     EZX9Q2K BSLLGWU2 1418 163Y012A0042 100";
const input: BoardingPassInput = {
  bcbp: BCBP,
  passengerDisplayName: "Alex Testperson",
  flightNo: "U2 1418",
  airlineName: "easyJet",
  from: "BSL",
  to: "LGW",
  fromName: "Basel-Mulhouse",
  toName: "London Gatwick",
  departureLocal: "2027-06-12T07:05",
  departureTz: "Europe/Paris",
};
const devConfig = loadWalletConfig({});

describe("buildBoardingPassJson", () => {
  const json = buildBoardingPassJson(input, devConfig) as any;

  it("is a boardingPass of transitType air", () => {
    expect(json.boardingPass.transitType).toBe("PKTransitTypeAir");
    expect(json.formatVersion).toBe(1);
  });

  it("carries the BCBP byte-identically in a PDF417 barcode", () => {
    expect(json.barcodes).toEqual([
      expect.objectContaining({ format: "PKBarcodeFormatPDF417", message: BCBP, messageEncoding: "iso-8859-1" }),
    ]);
  });

  it("uses the departure zone for relevantDate and takes the seat from the BCBP", () => {
    expect(json.relevantDate).toBe("2027-06-12T07:05:00.000+02:00");
    const seat = json.boardingPass.auxiliaryFields.find((f: any) => f.key === "seat");
    expect(seat.value).toBe("12A");
  });

  it("states it is not issued by the airline", () => {
    expect(json.organizationName).toBe("Checkin Pilot");
    expect(json.boardingPass.backFields[0].value).toMatch(/not issued by easyJet/);
  });

  it("refuses a BCBP that does not match the flight", () => {
    expect(() => buildBoardingPassJson({ ...input, to: "LTN" }, devConfig)).toThrow(/does not match/);
    expect(() => buildBoardingPassJson({ ...input, bcbp: "garbage" }, devConfig)).toThrow();
  });
});

describe("pkpass output", () => {
  const json = buildBoardingPassJson({ ...input, serialNumber: "test-serial-1" }, devConfig);

  it("refuses to sign without certificates unless dev mode is allowed", () => {
    expect(() => generatePkpass(json, devConfig)).toThrow(/Pass Type ID certificate/);
  });

  it("dev-signed: zip has pass.json, manifest with SHA-1 hashes, and a PKCS#7 signature", () => {
    const { buffer, mode } = generatePkpass(json, devConfig, { allowDevCertificates: true });
    expect(mode).toBe("dev-signed");
    const files = unzipSync(new Uint8Array(buffer));
    expect(Object.keys(files).sort()).toEqual(
      ["icon.png", "icon@2x.png", "icon@3x.png", "manifest.json", "pass.json", "signature"].sort(),
    );
    const pass = JSON.parse(Buffer.from(files["pass.json"]!).toString());
    expect(pass.passTypeIdentifier).toBe(DEV_PASS_TYPE_IDENTIFIER);
    expect(pass.barcodes[0].message).toBe(BCBP);
    expect(pass.boardingPass.transitType).toBe("PKTransitTypeAir");
    const manifest = JSON.parse(Buffer.from(files["manifest.json"]!).toString());
    expect(manifest["pass.json"]).toBe(createHash("sha1").update(files["pass.json"]!).digest("hex"));
    // signature parses as PKCS#7 signed data
    const der = forge.util.createBuffer(Buffer.from(files["signature"]!).toString("binary"));
    const p7 = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(der)) as any;
    expect(p7.certificates.length).toBe(2);
  });

  it("signed path uses configured certificates (here: dev certs injected via env PEMs)", () => {
    const certs = createDevCertificates("pass.test.example", "TEAMID1234");
    const config = loadWalletConfig({
      PASS_TYPE_IDENTIFIER: "pass.test.example",
      APPLE_TEAM_ID: "TEAMID1234",
      PASS_SIGNER_CERT_PEM: certs.signerCert,
      PASS_SIGNER_KEY_PEM: certs.signerKey,
      APPLE_WWDR_CERT_PEM: certs.wwdr,
    });
    const { mode, buffer } = generatePkpass(buildBoardingPassJson(input, config), config);
    expect(mode).toBe("signed");
    const pass = JSON.parse(Buffer.from(unzipSync(new Uint8Array(buffer))["pass.json"]!).toString());
    expect(pass.teamIdentifier).toBe("TEAMID1234");
  });

  it("unsigned bundle has a manifest and no signature", () => {
    const files = unzipSync(new Uint8Array(buildUnsignedPkpass(json)));
    expect(files["signature"]).toBeUndefined();
    expect(files["manifest.json"]).toBeDefined();
  });
});

describe("loadWalletConfig", () => {
  it("falls back to dev identifiers when nothing is configured", () => {
    expect(loadWalletConfig({}).certificates).toBeUndefined();
  });

  it("fails loudly on a partial configuration", () => {
    expect(() => loadWalletConfig({ PASS_TYPE_IDENTIFIER: "pass.x" })).toThrow(/missing: teamIdentifier/);
  });
});
