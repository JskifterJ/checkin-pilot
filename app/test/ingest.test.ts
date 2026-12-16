import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseBookingEmail } from "../src/ingest/parseEmail";
import { extractSegments, findDateTime, findPassengers, findPnr } from "../src/ingest/extract";

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures/emails", name));

describe("easyJet", () => {
  it("parses a MIME confirmation with outbound + return and two passengers", async () => {
    const r = await parseBookingEmail(fixture("easyjet-confirmation.eml"));
    expect(r.parser).toBe("easyjet");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.booking).toEqual({
      airline: "U2",
      pnr: "TST4QZ7",
      lastName: "Testperson",
      passengers: [
        { title: "MR", firstName: "Alex", lastName: "Testperson" },
        { title: "MS", firstName: "Sam", lastName: "Example" },
      ],
      flights: [
        { flightNo: "U2 1418", from: "BSL", to: "LGW", departureLocal: "2027-06-12T07:05", departureTz: "Europe/Paris" },
        { flightNo: "U2 1419", from: "LGW", to: "BSL", departureLocal: "2027-06-20T19:30", departureTz: "Europe/London" },
      ],
    });
  });

  it("parses a plain-text Gmail forward with quoted lines (easyJet Switzerland)", async () => {
    const r = await parseBookingEmail(fixture("easyjet-forwarded.txt"));
    expect(r.parser).toBe("easyjet");
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.booking.pnr).toBe("TST8RW2");
    expect(r.booking.airline).toBe("U2");
    expect(r.booking.flights).toEqual([
      { flightNo: "DS 1013", from: "GVA", to: "LIS", departureLocal: "2027-03-26T21:40", departureTz: "Europe/Zurich" },
    ]);
    expect(r.booking.passengers).toEqual([{ title: "MX", firstName: "Casey", lastName: "Fixture" }]);
  });
});

describe("Wizz Air", () => {
  it("parses an HTML-only, quoted-printable .eml", async () => {
    const r = await parseBookingEmail(fixture("wizzair-confirmation.eml"));
    expect(r.parser).toBe("wizzair");
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.booking).toMatchObject({
      airline: "W6",
      pnr: "FAKE9Z",
      lastName: "Sample",
      flights: [
        { flightNo: "W6 2276", from: "BSL", to: "BUD", departureLocal: "2027-03-14T06:10", departureTz: "Europe/Paris" },
      ],
    });
  });

  it("parses an Outlook forward with two Wizz Air Malta (W4) legs and upper-case names", async () => {
    const r = await parseBookingEmail(fixture("wizzair-forwarded.txt"));
    expect(r.parser).toBe("wizzair");
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.booking.pnr).toBe("FAKQ7M");
    expect(r.booking.flights.map((f) => [f.flightNo, f.from, f.to, f.departureLocal])).toEqual([
      ["W4 3301", "BUD", "OTP", "2027-04-02T23:55"],
      ["W4 3302", "OTP", "BUD", "2027-04-09T06:00"],
    ]);
    expect(r.booking.passengers.map((p) => `${p.firstName} ${p.lastName}`)).toEqual([
      "Riley Placeholder",
      "Taylor Placeholder",
    ]);
  });
});

describe("generic fallback", () => {
  it("parses a German Edelweiss confirmation and ignores the postcode 'CH 8001'", async () => {
    const r = await parseBookingEmail(fixture("generic-edelweiss-de.txt"));
    expect(r.parser).toBe("generic");
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.booking).toMatchObject({
      airline: "WK",
      pnr: "TSTW2K",
      lastName: "Muster-Fake",
      flights: [
        { flightNo: "WK 352", from: "ZRH", to: "PMI", departureLocal: "2027-05-21T10:40", departureTz: "Europe/Zurich" },
      ],
    });
  });

  it("returns ok:false with the missing time zone instead of guessing", async () => {
    const r = await parseBookingEmail(fixture("generic-unknown-airport.txt"));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.missing).toEqual(["departureTz for airport QQQ"]);
    expect(r.partial.pnr).toBe("TSTX9Y");
    expect(r.partial.passengers).toEqual([{ title: "MR", firstName: "Pat", lastName: "Nobody" }]);
  });

  it("returns ok:false for a newsletter", async () => {
    const r = await parseBookingEmail(fixture("newsletter-no-booking.txt"));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.missing).toEqual(expect.arrayContaining(["pnr", "flights", "passengers"]));
  });

  it("reports unsupported carriers as warnings", async () => {
    const r = await parseBookingEmail("Booking reference: TSTKL1\nKL 1958 Zurich (ZRH) to Amsterdam (AMS)\n01.08.2027 08:00\nMr Ann Example");
    expect(r.ok).toBe(false);
    expect(r.warnings).toContain("Carrier KL is not supported yet");
  });

  it("parses Vueling flights through the generic fallback", async () => {
    const r = await parseBookingEmail("Booking reference: TSTVY1\nVY 6201 Zurich (ZRH) to Barcelona (BCN)\n01.08.2027 08:00\nMr Ann Example");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.booking).toMatchObject({ airline: "VY", pnr: "TSTVY1", flights: [{ flightNo: "VY 6201", from: "ZRH", to: "BCN" }] });
  });
});

describe("extraction helpers", () => {
  it("finds dates in several European formats", () => {
    expect(findDateTime("Departs: Sat 12 Jun 2027 07:05")).toBe("2027-06-12T07:05");
    expect(findDateTime("14/03/2027 06:10")).toBe("2027-03-14T06:10");
    expect(findDateTime("21.05.2027 um 10:40")).toBe("2027-05-21T10:40");
    expect(findDateTime("21. Mai 2027 10:40")).toBe("2027-05-21T10:40");
    expect(findDateTime("2027-07-01 09:15")).toBe("2027-07-01T09:15");
    expect(findDateTime("32/13/2027 25:00")).toBeUndefined();
  });

  it("finds PNRs only next to a label and never all-digit codes", () => {
    expect(findPnr("Your booking reference: TSTAB1")).toBe("TSTAB1");
    expect(findPnr("Buchungsnummer TSTAB2")).toBe("TSTAB2");
    expect(findPnr("Order number 123456")).toBeUndefined();
    expect(findPnr("Booking reference: 123456")).toBeUndefined();
    expect(findPnr("random ABCDEF text")).toBeUndefined();
  });

  it("parses slash-format passenger names", () => {
    expect(findPassengers("TESTPERSON/ALEX MR")).toEqual([{ title: "MR", firstName: "Alex", lastName: "Testperson" }]);
  });

  it("needs a route and date near a flight number", () => {
    expect(extractSegments("Call us at LX 1234 or visit CH 8001")).toEqual([]);
  });
});

describe("easyJet, French e-mail with the real 2026 layout (synthetic data)", () => {
  it("reads city names, the EZS designator, French dates and the 'M' title", async () => {
    const r = await parseBookingEmail(fixture("easyjet-fr-real-layout.txt"));
    expect(r.parser).toBe("easyjet");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.booking.pnr).toBe("KTSTFR1");
    expect(r.booking.lastName).toBe("Testperson");
    expect(r.booking.passengers).toEqual([{ title: "M", firstName: "Alex Marie", lastName: "Testperson" }]);
    expect(r.booking.flights).toEqual([
      { flightNo: "DS 1539", from: "GVA", to: "CPH", departureLocal: "2026-12-17T17:15", departureTz: "Europe/Zurich" },
    ]);
  });

  it("parses French, German and Italian month abbreviations", () => {
    expect(findDateTime("jeu. 17 déc. 2026 17:15")).toBe("2026-12-17T17:15");
    expect(findDateTime("3 févr. 2027 06:40")).toBe("2027-02-03T06:40");
    expect(findDateTime("12 juil. 2027 09:05")).toBe("2027-07-12T09:05");
    expect(findDateTime("12 juin 2027 09:05")).toBe("2027-06-12T09:05");
    expect(findDateTime("1 août 2027 22:10")).toBe("2027-08-01T22:10");
    expect(findDateTime("4 März 2027 10:00")).toBe("2027-03-04T10:00");
    expect(findDateTime("9 giu 2027 11:30")).toBe("2027-06-09T11:30");
  });
});
