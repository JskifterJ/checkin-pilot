import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import bwipjs from "bwip-js/node";
import { PDFDocument } from "pdf-lib";
import { encodeBcbp } from "../src/wallet/bcbp";
import { runCli } from "../src/cli/program";

/** Synthetic BCBP for the easyJet fixture (TST4QZ7, U2 1418 BSL-LGW on 12 Jun 2027 = day 163). */
export const SAMPLE_BCBP = encodeBcbp({
  passengerName: "TESTPERSON/ALEX MR",
  electronicTicket: true,
  legs: [
    {
      pnr: "TST4QZ7",
      from: "BSL",
      to: "LGW",
      carrier: "U2",
      flightNumber: "1418",
      julianDate: 163,
      compartment: "Y",
      seat: "12A",
      checkInSequence: "0042",
      passengerStatus: "1",
      variableData: "",
    },
  ],
});

export const EASYJET_EML = join(__dirname, "fixtures", "emails", "easyjet-confirmation.eml");
/** One minute after easyJet check-in opens for U2 1418 (30 days before 07:05 Paris time). */
export const NOW_OPEN = "2027-05-13T07:06:00+02:00";

export function tempHome(): { home: string; cleanup: () => void } {
  const home = mkdtempSync(join(tmpdir(), "checkin-pilot-test-"));
  return { home, cleanup: () => rmSync(home, { recursive: true, force: true }) };
}

export async function barcodePng(text: string, bcid: "pdf417" | "azteccode" | "qrcode" = "pdf417"): Promise<Buffer> {
  return bwipjs.toBuffer({ bcid, text, scale: 3, paddingwidth: 10, paddingheight: 10, backgroundcolor: "FFFFFF" });
}

/** A one-page PDF with the barcode embedded as an image, like an airline PDF. */
export async function boardingPassPdf(texts: string[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (const text of texts) {
    const page = doc.addPage([595, 842]);
    page.drawText("BOARDING PASS (synthetic test data)", { x: 50, y: 780, size: 14 });
    const img = await doc.embedPng(await barcodePng(text));
    page.drawImage(img, { x: 50, y: 500, width: img.width / 2, height: img.height / 2 });
  }
  return Buffer.from(await doc.save());
}

export async function cli(argv: string[], env: NodeJS.ProcessEnv, extra: { stdin?: string; run?: Parameters<typeof runCli>[1]["run"] } = {}) {
  let stdout = "";
  let stderr = "";
  const code = await runCli(argv, {
    env: { ...env, NO_COLOR: "1" },
    stdout: (s) => (stdout += s),
    stderr: (s) => (stderr += s),
    readStdin: async () => extra.stdin ?? "",
    selfCommand: ["/usr/bin/node", "/opt/checkin-pilot/dist/cli.js"],
    run: extra.run ?? (() => { throw new Error("tests must not run external commands"); }),
  });
  return { code, stdout, stderr };
}
