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
