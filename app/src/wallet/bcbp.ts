/**
 * IATA Bar Coded Boarding Pass (BCBP, Resolution 792) — mandatory items only.
 *
 * Layout of the mandatory section (format code "M"):
 *
 *   Unique (once):     M | legs(1) | name(20) | eTicket(1)                         = 23 chars
 *   Per leg:           PNR(7) | from(3) | to(3) | carrier(3) | flightNo(5) |
 *                      julianDate(3) | compartment(1) | seat(4) | seq(5) | status(1) = 35 chars
 *                      + size of the following variable section, 2 hex chars      =  2 chars
 *
 * A one-leg pass without conditional data is therefore exactly 60 characters.
 * Conditional/airline-use and security data are not interpreted; the decoder
 * keeps them as raw strings so a decode -> encode round trip is byte-identical
 * (important: the gate scanner must read exactly what the airline issued).
 */

export interface BcbpLeg {
  pnr: string;
  from: string;
  to: string;
  carrier: string;
  /** Flight number digits, optionally followed by one operational suffix letter: "1418", "834A". */
  flightNumber: string;
  /** Day of year of the flight date (1-366), as encoded. */
  julianDate: number;
  compartment: string;
  /** "012A", or "" / "INF" style values are kept verbatim after trimming. */
  seat: string;
  /** Check-in sequence number, e.g. "0025". */
  checkInSequence: string;
  passengerStatus: string;
  /** Conditional + airline-use data following the mandatory leg fields, uninterpreted. */
  variableData: string;
}

export interface Bcbp {
  formatCode: "M";
  passengerName: string;
  electronicTicket: boolean;
  legs: BcbpLeg[];
  /** Anything after the last leg (e.g. "^" security section), uninterpreted. */
  trailing: string;
}

const padRight = (s: string, n: number) => {
  if (s.length > n) throw new Error(`BCBP field "${s}" longer than ${n} characters`);
  return s.padEnd(n, " ");
};

function assertCharset(value: string, field: string) {
  // BCBP is printable ASCII; Wallet encodes the message as ISO-8859-1.
  if (!/^[\x20-\x7E]*$/.test(value)) throw new Error(`BCBP ${field} must be printable ASCII`);
}

/** Formats a passenger name as "SURNAME/GIVEN" truncated to 20 chars, as airlines do. */
export function formatBcbpName(lastName: string, firstName: string): string {
  const clean = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/[^A-Z ]/g, "")
      .trim();
  return `${clean(lastName)}/${clean(firstName)}`.slice(0, 20);
}

export function dayOfYear(isoDate: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!m) throw new Error(`Expected YYYY-MM-DD, got ${isoDate}`);
  const d = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!);
  return Math.round((d - Date.UTC(+m[1]!, 0, 1)) / 86_400_000) + 1;
}

/**
 * Resolves a Julian day (no year in BCBP) to a calendar date: the first
 * matching date on or after `reference - 30 days`.
 */
export function resolveJulianDate(julian: number, reference: Date): string {
  const start = new Date(reference.getTime() - 30 * 86_400_000);
  for (let year = start.getUTCFullYear(); year <= start.getUTCFullYear() + 1; year++) {
    const d = new Date(Date.UTC(year, 0, julian));
    if (d.getUTCFullYear() === year && d >= new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()))) {
      return d.toISOString().slice(0, 10);
    }
  }
  throw new Error(`Cannot resolve Julian day ${julian}`);
}

function encodeFlightNumber(fn: string): string {
  const m = /^(\d{1,4})([A-Z]?)$/.exec(fn.trim());
  if (!m) throw new Error(`Invalid flight number "${fn}"`);
  return m[1]!.padStart(4, "0") + (m[2] || " ");
}

function encodeSeat(seat: string): string {
  const m = /^(\d{1,3})([A-Z])$/.exec(seat.trim());
  if (m) return m[1]!.padStart(3, "0") + m[2];
  return padRight(seat, 4);
}

function encodeSequence(seq: string): string {
  const m = /^(\d{1,4})([A-Z]?)$/.exec(seq.trim());
  if (m) return m[1]!.padStart(4, "0") + (m[2] || " ");
  return padRight(seq, 5);
}

export function encodeBcbp(pass: Omit<Bcbp, "formatCode" | "trailing"> & { trailing?: string }): string {
  if (pass.legs.length < 1 || pass.legs.length > 9) throw new Error("BCBP supports 1-9 legs");
  assertCharset(pass.passengerName, "passengerName");
  let out = "M" + String(pass.legs.length) + padRight(pass.passengerName, 20) + (pass.electronicTicket ? "E" : " ");
  for (const leg of pass.legs) {
    for (const [k, v] of Object.entries(leg)) if (typeof v === "string") assertCharset(v, k);
    if (leg.julianDate < 1 || leg.julianDate > 366) throw new Error("julianDate must be 1-366");
    if (leg.variableData.length > 255) throw new Error("variableData longer than 255");
    out +=
      padRight(leg.pnr, 7) +
      padRight(leg.from, 3) +
      padRight(leg.to, 3) +
      padRight(leg.carrier, 3) +
      encodeFlightNumber(leg.flightNumber) +
      String(leg.julianDate).padStart(3, "0") +
      padRight(leg.compartment, 1) +
      encodeSeat(leg.seat) +
      encodeSequence(leg.checkInSequence) +
      padRight(leg.passengerStatus, 1) +
      leg.variableData.length.toString(16).toUpperCase().padStart(2, "0") +
      leg.variableData;
  }
  return out + (pass.trailing ?? "");
}

export function decodeBcbp(input: string): Bcbp {
  if (input[0] !== "M") throw new Error(`Unsupported BCBP format code "${input[0] ?? ""}"`);
  const legCount = Number(input[1]);
  if (!Number.isInteger(legCount) || legCount < 1) throw new Error("Invalid number of legs");
  if (input.length < 23 + 37 * legCount) throw new Error(`BCBP too short (${input.length} chars)`);

  let pos = 2;
  const take = (n: number) => {
    if (pos + n > input.length) throw new Error("BCBP truncated");
    const s = input.slice(pos, pos + n);
    pos += n;
    return s;
  };

  const passengerName = take(20).trimEnd();
  const electronicTicket = take(1) === "E";
  const legs: BcbpLeg[] = [];
  for (let i = 0; i < legCount; i++) {
    const pnr = take(7).trim();
    const from = take(3).trim();
    const to = take(3).trim();
    const carrier = take(3).trim();
    const flightRaw = take(5);
    const julianRaw = take(3);
    const compartment = take(1);
    const seatRaw = take(4);
    const seqRaw = take(5);
    const passengerStatus = take(1);
    const sizeHex = take(2);
    const size = parseInt(sizeHex, 16);
    if (!/^[0-9A-Fa-f]{2}$/.test(sizeHex)) throw new Error(`Invalid variable-size field "${sizeHex}"`);
    const julianDate = Number(julianRaw);
    if (!Number.isInteger(julianDate)) throw new Error(`Invalid Julian date "${julianRaw}"`);
    const fm = /^0*(\d+)([A-Z ]?)$/.exec(flightRaw);
    const sm = /^0*(\d+)([A-Z])$/.exec(seatRaw);
    const qm = /^0*(\d+)([A-Z ]?)$/.exec(seqRaw);
    legs.push({
      pnr,
      from,
      to,
      carrier,
      flightNumber: fm ? fm[1]! + fm[2]!.trim() : flightRaw.trim(),
      julianDate,
      compartment,
      seat: sm ? sm[1]! + sm[2]! : seatRaw.trim(),
      checkInSequence: qm ? qm[1]!.padStart(4, "0") + qm[2]!.trim() : seqRaw.trim(),
      passengerStatus,
      variableData: take(size),
    });
  }
  return { formatCode: "M", passengerName, electronicTicket, legs, trailing: input.slice(pos) };
}
