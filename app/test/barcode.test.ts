import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { scanBoardingPass } from "../src/barcode/decode";
import { encodeGrayPng, toGray } from "../src/barcode/png";
import { SAMPLE_BCBP, barcodePng, boardingPassPdf, tempHome } from "./helpers";

const realFetch = globalThis.fetch;
beforeAll(() => {
  // Decoding must be fully offline (zxing-wasm would otherwise fetch its .wasm from a CDN).
  globalThis.fetch = vi.fn(() => Promise.reject(new Error("network access attempted"))) as typeof fetch;
});
afterAll(() => (globalThis.fetch = realFetch));

describe("barcode decode round trip (bwip-js encode -> zxing-wasm decode)", () => {
  it.each(["pdf417", "azteccode", "qrcode"] as const)("%s PNG gives back the BCBP byte for byte", async (bcid) => {
    const scan = await scanBoardingPass({ bytes: await barcodePng(SAMPLE_BCBP, bcid) });
    expect(scan.bcbp).toEqual([SAMPLE_BCBP]);
    expect(scan.source).toBe("image");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("finds barcodes in images embedded in a PDF, one per passenger page", async () => {
    const second = SAMPLE_BCBP.replace("TESTPERSON/ALEX MR  ", "EXAMPLE/SAM MS      ").replace("012A", "012B");
    const scan = await scanBoardingPass({ bytes: await boardingPassPdf([SAMPLE_BCBP, second]) });
    expect(scan.source).toBe("pdf");
    expect(scan.bcbp).toEqual([SAMPLE_BCBP, second]);
    expect(scan.formats).toEqual(["PDF417", "PDF417"]);
  });

  it("reads from a file path", async () => {
    const { home, cleanup } = tempHome();
    try {
      const path = join(home, "pass.png");
      writeFileSync(path, await barcodePng(SAMPLE_BCBP));
      expect((await scanBoardingPass({ path })).bcbp).toEqual([SAMPLE_BCBP]);
    } finally {
      cleanup();
    }
  });

  it("ignores barcodes that are not BCBP and explains what to do", async () => {
    await expect(scanBoardingPass({ bytes: await barcodePng("https://example.org/promo", "qrcode") })).rejects.toThrow(/not IATA BCBP/);
  });

  it("accepts BCBP text and rejects other text", async () => {
    expect((await scanBoardingPass({ text: SAMPLE_BCBP })).source).toBe("text");
    await expect(scanBoardingPass({ text: "hello" })).rejects.toThrow(/BCBP/);
  });
});

describe("png helpers", () => {
  it("converts 1-bit, RGB and RGBA pixels to gray and encodes a PNG", () => {
    expect([...toGray(8, 1, 1, new Uint8Array([0b10100000]))].slice(0, 3)).toEqual([255, 0, 255]);
    expect([...toGray(1, 1, 2, new Uint8Array([255, 255, 255]))]).toEqual([255]);
    expect([...toGray(1, 1, 3, new Uint8Array([0, 0, 0, 0]))]).toEqual([255]); // transparent -> white
    const png = encodeGrayPng(2, 2, new Uint8Array([0, 255, 255, 0]));
    expect(png.subarray(1, 4).toString()).toBe("PNG");
  });
});

afterEach(() => vi.clearAllMocks());

describe("rasterizePdf (vector-barcode PDFs, e.g. easyJet 2026)", () => {
  const hasTool = ["pdftoppm", "mutool", "gs"].some((c) => {
    try {
      require("node:child_process").execFileSync("which", [c], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  });
  it.skipIf(!hasTool)("renders a vector-only PDF page to PNG locally", async () => {
    const { rasterizePdf } = await import("../src/barcode/decode");
    // One page with a filled rectangle drawn as a vector path (no embedded image).
    const content = "0 0 0 rg 20 20 100 40 re f";
    const objs = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Contents 4 0 R >>",
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ];
    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [];
    objs.forEach((o, i) => {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const pages = rasterizePdf(new TextEncoder().encode(pdf), 72);
    expect(pages.length).toBe(1);
    expect(Array.from(pages[0]!.slice(1, 4))).toEqual([0x50, 0x4e, 0x47]); // "PNG"
  });
});
