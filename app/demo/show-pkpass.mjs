// Prints what is inside a .pkpass: the files and the key fields of pass.json.
import { readFileSync, statSync } from "node:fs";
import { unzipSync } from "fflate";

const c = (code) => (s) => (process.env.NO_COLOR ? s : `\x1b[${code}m${s}\x1b[0m`);
const dim = c(2), bold = c(1), green = c(32);
for (const file of process.argv.slice(2)) {
  const zip = unzipSync(readFileSync(file));
  console.log(`${bold(file.split("/").pop())}  ${dim(`${(statSync(file).size / 1024).toFixed(1)} KB`)}`);
  for (const [name, data] of Object.entries(zip)) console.log(dim(`  ${name.padEnd(14)} ${data.length} B`));
  const p = JSON.parse(Buffer.from(zip["pass.json"]).toString());
  const bp = p.boardingPass;
  const field = (arr, key) => arr.find((f) => f.key === key)?.value;
  console.log(`  ${green("boarding pass")}  ${field(bp.headerFields, "flight")}  ${field(bp.primaryFields, "origin")} → ${field(bp.primaryFields, "destination")}  ${field(bp.secondaryFields, "passenger")}  seat ${field(bp.auxiliaryFields, "seat")}`);
  console.log(`  ${dim("barcode")}        ${p.barcodes[0].format}  ${dim(JSON.stringify(p.barcodes[0].message))}`);
  console.log(`  ${dim("signed")}         ${zip.signature ? green("yes") : "no (needs an Apple Pass Type ID certificate)"}`);
}
