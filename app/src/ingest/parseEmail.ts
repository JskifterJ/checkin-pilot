import { simpleParser } from "mailparser";
import type { AirlineCode, Booking, Flight } from "../domain/types";
import { airportTz } from "./airports";
import { CARRIER_ALIASES, extractSegments, findPassengers, findPnr, type RawSegment } from "./extract";

export type ParserId = "easyjet" | "wizzair" | "generic";

export type ParseResult =
  | { ok: true; parser: ParserId; booking: Booking; warnings: string[] }
  | { ok: false; parser: ParserId; partial: Partial<Booking>; missing: string[]; warnings: string[] };

export interface EmailText {
  from: string;
  subject: string;
  text: string;
}

const looksLikeMime = (raw: string) =>
  /^(?:[A-Za-z-]+:[^\n]*\r?\n)+/.test(raw) && /^(?:from|subject|mime-version|content-type):/im.test(raw.slice(0, 4000));

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|h\d|li|table)>/gi, "\n")
    .replace(/<\/t[dh]>/gi, "  ")
    .replace(/<[^>]+>/g, "")
    .replace(/&rarr;/g, "->")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(+n))
    .replace(/[ \t]+\n/g, "\n");
}

/** Decodes an .eml (MIME, quoted-printable, HTML-only) or passes plain text through. */
export async function emailToText(raw: string | Buffer): Promise<EmailText> {
  const str = typeof raw === "string" ? raw : raw.toString("utf8");
  let from = "";
  let subject = "";
  let text = str;
  if (looksLikeMime(str)) {
    const mail = await simpleParser(raw);
    from = mail.from?.text ?? "";
    subject = mail.subject ?? "";
    // Use our own HTML flattening too: mailparser's glues table cells ("FLIGHTW6 2276").
    // Segments/passengers are de-duplicated, so reading both versions is safe.
    text = [mail.text ?? "", typeof mail.html === "string" ? htmlToText(mail.html) : ""].join("\n");
  } else if (/<html|<body|<table/i.test(str)) {
    text = htmlToText(str);
  }
  // Unquote forwarded/replied text ("> line").
  text = text.replace(/^[ \t]*>[ \t]?/gm, "");
  return { from, subject, text: `${subject}\n${text}` };
}

function detectParser(mail: EmailText): ParserId {
  const hay = `${mail.from}\n${mail.text}`;
  if (/easyjet\.com|\beasyJet\b/i.test(hay) && /\b(EZY|EZS|EJU|U2|DS|EC)\s?\d{1,4}\b/.test(hay)) return "easyjet";
  if (/wizzair\.com|\bWizz\s?Air\b|\bWIZZ\b/i.test(hay) && /\b(W6|W4|W9|WZZ)\s?\d{1,4}\b/.test(hay)) return "wizzair";
  return "generic";
}

function toFlights(segments: RawSegment[], missing: string[], warnings: string[]): { flights: Flight[]; airlines: AirlineCode[] } {
  const flights: Flight[] = [];
  const airlines: AirlineCode[] = [];
  for (const s of segments) {
    const alias = CARRIER_ALIASES[s.designator];
    if (!alias) {
      warnings.push(`Carrier ${s.designator} is not supported yet`);
      continue;
    }
    const tz = airportTz(s.from);
    if (!tz) missing.push(`departureTz for airport ${s.from}`);
    flights.push({
      flightNo: `${alias.iata} ${s.number}`,
      from: s.from,
      to: s.to,
      departureLocal: s.departureLocal,
      departureTz: tz ?? "",
    });
    airlines.push(alias.airline);
  }
  return { flights, airlines };
}

/**
 * Parses a forwarded booking confirmation into a Booking.
 *
 * easyJet / Wizz Air get dedicated settings (PNR length, carrier filter); any
 * other e-mail goes through the generic fallback (labelled 6-char PNR,
 * IATA flight numbers with a route + date nearby). Never guesses a missing
 * time zone or PNR: it returns `ok: false` with `missing` so the UI can ask.
 */
export async function parseBookingEmail(raw: string | Buffer): Promise<ParseResult> {
  const mail = await emailToText(raw);
  const parser = detectParser(mail);
  const warnings: string[] = [];
  const missing: string[] = [];

  // easyJet references seen as 6-7 chars (unverified, check in spike); others 6.
  const pnr = findPnr(mail.text, parser === "easyjet" ? [6, 7] : [6, 6]);
  const segments = extractSegments(mail.text, { knownCarriersOnly: parser !== "generic" });
  const { flights, airlines } = toFlights(segments, missing, warnings);
  const passengers = findPassengers(mail.text);

  if (!pnr) missing.push("pnr");
  if (flights.length === 0) missing.push("flights");
  if (passengers.length === 0) missing.push("passengers");

  const distinct = [...new Set(airlines)];
  if (distinct.length > 1) warnings.push(`Several airlines in one e-mail (${distinct.join(", ")}); using ${distinct[0]}`);
  const airline = distinct[0];
  if (!airline && flights.length === 0 && segments.length > 0) missing.push("airline");

  flights.sort((a, b) => a.departureLocal.localeCompare(b.departureLocal));
  const partial: Partial<Booking> = {
    ...(airline ? { airline } : {}),
    ...(pnr ? { pnr } : {}),
    ...(passengers[0] ? { lastName: passengers[0].lastName } : {}),
    passengers,
    flights,
  };

  if (missing.length || !airline) return { ok: false, parser, partial, missing, warnings };
  return { ok: true, parser, booking: partial as Booking, warnings };
}
