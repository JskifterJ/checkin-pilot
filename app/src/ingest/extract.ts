import type { AirlineCode, Passenger } from "../domain/types";

/** Carrier designators (IATA 2-char and ICAO 3-letter as printed in e-mails) -> booking airline. */
export const CARRIER_ALIASES: Record<string, { iata: string; airline: AirlineCode }> = {
  U2: { iata: "U2", airline: "U2" }, EZY: { iata: "U2", airline: "U2" },
  DS: { iata: "DS", airline: "U2" }, EZS: { iata: "DS", airline: "U2" }, // easyJet Switzerland
  EC: { iata: "EC", airline: "U2" }, EJU: { iata: "EC", airline: "U2" }, // easyJet Europe
  W6: { iata: "W6", airline: "W6" }, WZZ: { iata: "W6", airline: "W6" },
  W4: { iata: "W4", airline: "W6" }, W9: { iata: "W9", airline: "W6" }, // Wizz Air Malta / UK
  FR: { iata: "FR", airline: "FR" }, RYR: { iata: "FR", airline: "FR" }, RK: { iata: "RK", airline: "FR" },
  VY: { iata: "VY", airline: "VY" }, VLG: { iata: "VY", airline: "VY" },
  LX: { iata: "LX", airline: "LX" }, SWR: { iata: "LX", airline: "LX" },
  LH: { iata: "LH", airline: "LH" }, DLH: { iata: "LH", airline: "LH" },
  WK: { iata: "WK", airline: "WK" }, EDW: { iata: "WK", airline: "WK" },
};

export interface RawSegment {
  /** Designator as printed (EZY, W6, ...). */
  designator: string;
  number: string;
  from: string;
  to: string;
  departureLocal: string;
}

/** Month names and abbreviations in EN/DE/FR/IT/ES, matched by longest prefix (accents removed). */
const MONTH_PREFIXES: Array<[string, number]> = [
  ["juil", 7], ["juin", 6], ["janv", 1], ["gen", 1], ["ene", 1], ["jan", 1], ["fev", 2], ["feb", 2],
  ["mars", 3], ["marz", 3], ["mar", 3], ["avr", 4], ["apr", 4], ["abr", 4], ["mai", 5], ["may", 5], ["mag", 5],
  ["giu", 6], ["jun", 6], ["lug", 7], ["jul", 7], ["aou", 8], ["ago", 8], ["aug", 8], ["sett", 9], ["sep", 9],
  ["set", 9], ["oct", 10], ["okt", 10], ["ott", 10], ["nov", 11], ["dic", 12], ["dez", 12], ["dec", 12],
];
const stripAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function monthFromName(name: string): number | undefined {
  const n = stripAccents(name);
  let best: [string, number] | undefined;
  for (const entry of MONTH_PREFIXES) if (n.startsWith(entry[0]) && (!best || entry[0].length > best[0].length)) best = entry;
  return best?.[1];
}
const pad = (n: number | string) => String(n).padStart(2, "0");

/** Finds the first departure date + time in a chunk of text. European day-first order is assumed. */
export function findDateTime(text: string): string | undefined {
  const patterns: Array<[RegExp, (m: RegExpExecArray) => [number, number, number, string, string] | undefined]> = [
    // 2027-03-14 06:10 / 2027-03-14T06:10
    [/(\d{4})-(\d{2})-(\d{2})[T\s,]+(\d{1,2}):(\d{2})/, (m) => [+m[1]!, +m[2]!, +m[3]!, m[4]!, m[5]!]],
    // 14/03/2027 06:10, 21.05.2027 um 10:40
    [
      /\b(\d{1,2})[./](\d{1,2})[./](\d{4})[,\s]+(?:um\s+|at\s+|à\s+|alle\s+)?(\d{1,2})[:.h](\d{2})\b/i,
      (m) => [+m[3]!, +m[2]!, +m[1]!, m[4]!, m[5]!],
    ],
    // Sat 12 Jun 2027 07:05, 12 June 2027, 07:05, 21. Mai 2027 10:40
    [
      /\b(\d{1,2})\.?\s+(\p{L}{3,9})\.?\s+(\d{4})[,\s]+(?:um\s+|at\s+|à\s+|alle\s+)?(\d{1,2})[:h](\d{2})\b/u,
      (m) => {
        const month = monthFromName(m[2]!);
        return month ? [+m[3]!, month, +m[1]!, m[4]!, m[5]!] : undefined;
      },
    ],
  ];
  let best: { index: number; value: string } | undefined;
  for (const [re, toParts] of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    const parts = toParts(m);
    if (!parts) continue;
    const [y, mo, d, hh, mm] = parts;
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || +hh > 23 || +mm > 59) continue;
    if (!best || m.index < best.index) best = { index: m.index, value: `${y}-${pad(mo)}-${pad(d)}T${pad(hh)}:${mm}` };
  }
  return best?.value;
}

/** City names (EN/FR/DE/IT, accents removed) -> main airport, for e-mails that print cities, not codes. */
const CITY_IATA: Record<string, string> = {
  geneve: "GVA", geneva: "GVA", genf: "GVA", ginevra: "GVA", zurich: "ZRH", zuerich: "ZRH", zurigo: "ZRH",
  bale: "BSL", basel: "BSL", basilea: "BSL", "bale-mulhouse": "BSL", "basel-mulhouse": "BSL", "bale mulhouse": "BSL",
  copenhague: "CPH", copenhagen: "CPH", kopenhagen: "CPH", copenaghen: "CPH", kobenhavn: "CPH",
  "londres gatwick": "LGW", "london gatwick": "LGW", "londres luton": "LTN", "london luton": "LTN",
  "london stansted": "STN", "londres stansted": "STN", "london heathrow": "LHR", "londres heathrow": "LHR",
  amsterdam: "AMS", berlin: "BER", "berlin brandenburg": "BER", lisbonne: "LIS", lisbon: "LIS", lissabon: "LIS",
  porto: "OPO", barcelone: "BCN", barcelona: "BCN", madrid: "MAD", "palma de majorque": "PMI", "palma de mallorca": "PMI",
  malaga: "AGP", nice: "NCE", nizza: "NCE", lyon: "LYS", marseille: "MRS", bordeaux: "BOD", toulouse: "TLS", nantes: "NTE",
  "paris charles de gaulle": "CDG", "paris orly": "ORY", bruxelles: "BRU", brussels: "BRU", brussel: "BRU",
  "rome fiumicino": "FCO", "rom fiumicino": "FCO", "roma fiumicino": "FCO", naples: "NAP", napoli: "NAP", neapel: "NAP",
  "milan malpensa": "MXP", "mailand malpensa": "MXP", "milano malpensa": "MXP", venise: "VCE", venice: "VCE", venedig: "VCE",
  edimbourg: "EDI", edinburgh: "EDI", manchester: "MAN", bristol: "BRS", dublin: "DUB", vienne: "VIE", vienna: "VIE", wien: "VIE",
  prague: "PRG", prag: "PRG", budapest: "BUD", athenes: "ATH", athens: "ATH", athen: "ATH", hambourg: "HAM", hamburg: "HAM",
  munich: "MUC", munchen: "MUC", muenchen: "MUC", stockholm: "ARN", oslo: "OSL", helsinki: "HEL", marrakech: "RAK",
};
function cityToIata(name: string): string | undefined {
  const n = stripAccents(name).replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  return CITY_IATA[n];
}
/** "Genève (T1) à Copenhague", "Basel to London Gatwick", "Zürich nach Berlin" on one line. */
function findCityRoute(text: string): [string, string] | undefined {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[|*]/g, " ").trim();
    const m = /^(.+?)\s+(?:à|a|to|nach|→|->|–|-)\s+(.+)$/u.exec(line);
    if (!m) continue;
    const from = cityToIata(m[1]!), to = cityToIata(m[2]!);
    if (from && to && from !== to) return [from, to];
  }
  return undefined;
}

/** First two distinct airport codes in a chunk: "(BSL) ... (LGW)" or "BSL - LGW". */
export function findRoute(text: string): [string, string] | undefined {
  const codes: string[] = [];
  for (const m of text.matchAll(/\(([A-Z]{3})\)/g)) if (!codes.includes(m[1]!)) codes.push(m[1]!);
  if (codes.length >= 2) return [codes[0]!, codes[1]!];
  const pair = /\b([A-Z]{3})\s*(?:-|–|→|->|>|to|nach|à)\s*([A-Z]{3})\b/.exec(text);
  return pair ? [pair[1]!, pair[2]!] : findCityRoute(text);
}

const FLIGHT_RE = /\b(EZY|EZS|EJU|WZZ|RYR|SWR|DLH|EDW|[A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{1,4})\b/g;

/**
 * Extracts flight segments. A flight-number-shaped token only counts as a
 * flight if a route and a departure date/time follow it before the next
 * candidate, which filters out postcodes ("CH 8001"), prices and the like.
 */
export function extractSegments(text: string, opts: { knownCarriersOnly?: boolean } = {}): RawSegment[] {
  const candidates = [...text.matchAll(FLIGHT_RE)].filter((m) => !opts.knownCarriersOnly || CARRIER_ALIASES[m[1]!]);
  const segments: RawSegment[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const m = candidates[i]!;
    const start = m.index! + m[0].length;
    const nextIdx = candidates.slice(i + 1).find((c) => findRoute(text.slice(c.index!, c.index! + 300)))?.index;
    const end = Math.min(nextIdx ?? text.length, start + 400);
    const window = text.slice(start, end);
    // Some e-mails (easyJet FR 2026) print the route line just above the flight number.
    const prevEnd = i > 0 ? candidates[i - 1]!.index! + candidates[i - 1]![0].length : 0;
    const before = text.slice(Math.max(prevEnd, m.index! - 200), m.index!);
    const route = findRoute(window) ?? findCityRoute(before);
    const dt = findDateTime(window);
    if (!route || !dt) continue;
    segments.push({ designator: m[1]!, number: m[2]!, from: route[0], to: route[1], departureLocal: dt });
  }
  // de-duplicate (HTML + text parts can repeat the itinerary)
  const seen = new Set<string>();
  return segments.filter((s) => {
    const k = `${s.designator}${s.number}|${s.departureLocal}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const PNR_LABELS = [
  "booking reference", "booking ref", "booking code", "booking number", "confirmation code", "confirmation number",
  "reservation code", "record locator", "pnr", "buchungsnummer", "buchungscode", "buchungsreferenz",
  "reservierungsnummer", "code de réservation", "référence de réservation", "numéro de réservation",
  "codice di prenotazione",
];

/** Booking reference next to a known label. Must contain a letter (pure digits are usually order numbers). */
export function findPnr(text: string, lengths: [number, number] = [6, 6]): string | undefined {
  const labels = PNR_LABELS.map((l) => l.replace(/ /g, "\\s+")).join("|");
  const re = new RegExp(`(?:${labels})\\s*[:#]?\\s*(?:is\\s+)?([A-Z0-9]{${lengths[0]},${lengths[1]}})\\b`, "gi");
  for (const m of text.matchAll(re)) {
    const code = m[1]!;
    if (code === code.toUpperCase() && /[A-Z]/.test(code)) return code;
  }
  return undefined;
}

const TITLES = "MR|MRS|MS|MX|MISS|MSTR|DR|HERR|FRAU|MME|MLLE|M";
const cap = (s: string) =>
  s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, p: string, c: string) => p + c.toUpperCase());

/** Passenger names written as "Mr Alex Testperson" lines or "TESTPERSON/ALEX MR". */
export function findPassengers(text: string): Passenger[] {
  const out: Passenger[] = [];
  const titled = new RegExp(
    `^[ \\t>*•|-]*(?:\\d+\\.[ \\t]*)?(?:passengers?(?:\\(s\\))?:[ \\t]*)?(${TITLES})\\.?[ \\t]+([\\p{L}'-]+(?:[ \\t]+[\\p{L}'-]+)+)[ \\t|]*\\r?$`,
    "gimu",
  );
  for (const m of text.matchAll(titled)) {
    const parts = m[2]!.trim().split(/\s+/);
    out.push({ title: m[1]!.toUpperCase(), firstName: cap(parts.slice(0, -1).join(" ")), lastName: cap(parts.at(-1)!) });
  }
  const slashed = new RegExp(`\\b([A-Z][A-Z'-]+)\\/([A-Z][A-Z' -]*?)\\s*(${TITLES})?\\b(?=\\s|$)`, "gm");
  for (const m of text.matchAll(slashed)) {
    out.push({ title: m[3], firstName: cap(m[2]!.trim()), lastName: cap(m[1]!) });
  }
  const seen = new Set<string>();
  return out.filter((p) => {
    const k = `${p.firstName}|${p.lastName}`.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
