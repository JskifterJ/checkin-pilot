// Renders a SYNTHETIC boarding-pass barcode (IATA BCBP in PDF417) to a PNG,
// standing in for the PDF/screenshot an agent downloads after checking in.
import { writeFileSync } from "node:fs";
import bwipjs from "bwip-js/node";
import { encodeBcbp, dayOfYear } from "../dist/index.js";

const out = process.argv[2] ?? "boarding-pass.png";
const bcbp = encodeBcbp({
  passengerName: "EXAMPLE/ALEX MR",
  electronicTicket: true,
  legs: [
    {
      pnr: "DEMO7K",
      from: "BSL",
      to: "LGW",
      carrier: "U2",
      flightNumber: "1418",
      julianDate: dayOfYear("2027-06-12"),
      compartment: "Y",
      seat: "7A",
      checkInSequence: "0031",
      passengerStatus: "1",
      variableData: "",
    },
  ],
});
const png = await bwipjs.toBuffer({ bcid: "pdf417", text: bcbp, scale: 3, paddingwidth: 12, paddingheight: 12, backgroundcolor: "FFFFFF" });
writeFileSync(out, png);
console.log(bcbp);
