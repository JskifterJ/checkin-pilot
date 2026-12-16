import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { decodeBcbp } from "../wallet/bcbp";
import { encodeGrayPng, toGray } from "./png";

/**
 * Reads boarding-pass barcodes (PDF417, Aztec, QR) from images and PDFs,
 * entirely offline: zxing-wasm with its WebAssembly binary loaded from
 * node_modules (its default would fetch it from a CDN), and pdf.js for PDFs.
 */

export interface DecodedBarcode {
  text: string;
  format: string;
}

export interface BoardingPassScan {
  /** Distinct BCBP strings found, in page order. A PDF may hold one per passenger. */
  bcbp: string[];
  source: "image" | "pdf" | "text";
  formats: string[];
  /** Barcodes found that are not IATA BCBP (e.g. a marketing QR code). */
  ignored: DecodedBarcode[];
}

type ZXingReader = typeof import("zxing-wasm/reader");
let reader: Promise<ZXingReader> | undefined;

function loadReader(): Promise<ZXingReader> {
  reader ??= (async () => {
    const mod = await import("zxing-wasm/reader");
    const require = createRequire(import.meta.url);
    const wasm = readFileSync(require.resolve("zxing-wasm/reader/zxing_reader.wasm"));
    const wasmBinary = wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength);
    await mod.prepareZXingModule({ overrides: { wasmBinary }, fireImmediately: true });
    return mod;
  })();
  return reader;
}

/** Decodes every PDF417 / Aztec / QR code in a PNG, JPEG, GIF or BMP image. */
export async function decodeImage(bytes: Uint8Array): Promise<DecodedBarcode[]> {
  const { readBarcodes } = await loadReader();
  const results = await readBarcodes(bytes, {
    formats: ["PDF417", "Aztec", "QRCode", "DataMatrix"],
    tryHarder: true,
    tryRotate: true,
    tryInvert: true,
    maxNumberOfSymbols: 16,
  });
  return results.filter((r) => r.isValid && r.text).map((r) => ({ text: r.text, format: r.format }));
}

/** Extracts raster images from a PDF and decodes barcodes in them. */
export async function decodePdf(bytes: Uint8Array): Promise<DecodedBarcode[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const found: DecodedBarcode[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const ops = await page.getOperatorList();
      for (let i = 0; i < ops.fnArray.length; i++) {
        if (ops.fnArray[i] !== pdfjs.OPS.paintImageXObject) continue;
        const name = (ops.argsArray[i] as unknown[])[0] as string;
        const img = await new Promise<{ width: number; height: number; kind?: number; data?: Uint8Array } | null>((resolve) => {
          try {
            page.objs.get(name, resolve);
          } catch {
            resolve(null);
          }
        });
        if (!img?.data || !img.kind) continue;
        const png = encodeGrayPng(img.width, img.height, toGray(img.width, img.height, img.kind, img.data));
        found.push(...(await decodeImage(png)));
      }
    }
  } finally {
    await task.destroy();
  }
  return found;
}

export const looksLikeBcbp = (s: string) => /^M[1-9].{20}[E ]/.test(s) && s.length >= 58;

function isPdf(b: Uint8Array) {
  return b.length > 4 && Buffer.from(b.subarray(0, 5)).toString("latin1") === "%PDF-";
}

/**
 * Accepts a file path (PDF or image), raw bytes, or a BCBP string, and returns
 * the BCBP strings it contains. Throws with a helpful message when none is found.
 */
export async function scanBoardingPass(input: { path?: string; bytes?: Uint8Array; text?: string }): Promise<BoardingPassScan> {
  if (input.text !== undefined) {
    const text = input.text.replace(/\r?\n$/, "");
    if (!looksLikeBcbp(text)) throw new Error("That text is not an IATA BCBP string (it should start with M1 and be at least 60 characters)");
    decodeBcbp(text);
    return { bcbp: [text], source: "text", formats: ["text"], ignored: [] };
  }
  let bytes = input.bytes;
  if (!bytes) {
    if (!input.path || !existsSync(input.path)) throw new Error(`File not found: ${input.path ?? "(none)"}`);
    bytes = readFileSync(input.path);
  }
  const pdf = isPdf(bytes);
  const codes = pdf ? await decodePdf(bytes) : await decodeImage(bytes);
  const bcbp: string[] = [];
  const formats: string[] = [];
  const ignored: DecodedBarcode[] = [];
  for (const c of codes) {
    let valid = false;
    if (looksLikeBcbp(c.text)) {
      try {
        decodeBcbp(c.text);
        valid = true;
      } catch {
        /* not a BCBP */
      }
    }
    if (!valid) ignored.push(c);
    else if (!bcbp.includes(c.text)) (bcbp.push(c.text), formats.push(c.format));
  }
  if (bcbp.length === 0) {
    const hint = pdf
      ? "No boarding-pass barcode found in the PDF's images. Some airlines draw the barcode as vector graphics: take a screenshot of the barcode (PNG) and pass that instead, or pass the BCBP text."
      : "No boarding-pass barcode found in the image. Use a sharper, uncropped screenshot of the barcode, or pass the BCBP text.";
    throw new Error(ignored.length ? `${hint} (Found ${ignored.length} other barcode(s) that are not IATA BCBP.)` : hint);
  }
  return { bcbp, source: pdf ? "pdf" : "image", formats, ignored };
}
