import { describe, expect, it } from "vitest";
import { dayOfYear, decodeBcbp, encodeBcbp, formatBcbpName, resolveJulianDate } from "../src/wallet/bcbp";

// Synthetic example: fake passenger, fake PNR.
const SINGLE =
  "M1TESTPERSON/ALEX     EZX9Q2K BSLLGWU2 1418 163Y012A0042 100";

describe("BCBP mandatory fields", () => {
  it("encodes a one-leg pass as exactly 60 characters in the IATA layout", () => {
    const s = encodeBcbp({
      passengerName: "TESTPERSON/ALEX",
      electronicTicket: true,
      legs: [
        {
          pnr: "ZX9Q2K",
          from: "BSL",
          to: "LGW",
          carrier: "U2",
          flightNumber: "1418",
          julianDate: 163,
          compartment: "Y",
          seat: "12A",
          checkInSequence: "42",
          passengerStatus: "1",
          variableData: "",
        },
      ],
    });
    expect(s).toHaveLength(60);
    expect(s).toBe("M1TESTPERSON/ALEX     EZX9Q2K BSLLGWU2 1418 163Y012A0042 100");
    // field positions per Res. 792
    expect(s.slice(2, 22)).toBe("TESTPERSON/ALEX     ");
    expect(s.slice(23, 30)).toBe("ZX9Q2K ");
    expect(s.slice(36, 39)).toBe("U2 ");
    expect(s.slice(39, 44)).toBe("1418 ");
    expect(s.slice(44, 47)).toBe("163");
    expect(s.slice(58, 60)).toBe("00");
  });

  it("decodes the mandatory fields", () => {
    const p = decodeBcbp(SINGLE);
    expect(p.passengerName).toBe("TESTPERSON/ALEX");
    expect(p.electronicTicket).toBe(true);
    expect(p.legs).toHaveLength(1);
    expect(p.legs[0]).toMatchObject({
      pnr: "ZX9Q2K",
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
    });
  });

  it("round-trips byte-identically, including conditional data and a security section", () => {
    const leg1Var = ">5180  W6163BW6              2A0000000000000 W6                        N";
    const twoLegs =
      "M2SAMPLE/JORDAN MS    E" +
      "QF8Z3A BSLBUDW6 2276 073Y001C0007 1" + leg1Var.length.toString(16).toUpperCase().padStart(2, "0") + leg1Var +
      "QF8Z3A BUDOTPW6 3301A073Y014F0099 100" +
      "^160FAKESIGNATURE";
    const decoded = decodeBcbp(twoLegs);
    expect(decoded.legs).toHaveLength(2);
    expect(decoded.legs[0]!.variableData).toBe(leg1Var);
    expect(decoded.legs[1]!.flightNumber).toBe("3301A");
    expect(decoded.trailing).toBe("^160FAKESIGNATURE");
    expect(encodeBcbp(decoded)).toBe(twoLegs);
  });

  it("rejects malformed input", () => {
    expect(() => decodeBcbp("X1FOO")).toThrow(/format code/);
    expect(() => decodeBcbp(SINGLE.slice(0, 50))).toThrow(/too short/);
    expect(() => decodeBcbp(SINGLE.slice(0, 58) + "ZZ")).toThrow(/variable-size/);
  });

  it("rejects fields that overflow or are not ASCII", () => {
    const base = decodeBcbp(SINGLE);
    expect(() => encodeBcbp({ ...base, passengerName: "A".repeat(21) })).toThrow(/longer than 20/);
    expect(() => encodeBcbp({ ...base, passengerName: "MÜLLER/ANNA" })).toThrow(/ASCII/);
    expect(() => encodeBcbp({ ...base, legs: [{ ...base.legs[0]!, flightNumber: "12345" }] })).toThrow(/flight number/);
  });
});

describe("BCBP helpers", () => {
  it("formats names as SURNAME/GIVEN, ASCII-folded and truncated to 20", () => {
    expect(formatBcbpName("Müller-Testfall", "Zoë")).toBe("MULLERTESTFALL/ZOE");
    expect(formatBcbpName("Verylongfakesurname", "Alexandra")).toBe("VERYLONGFAKESURNAME/");
  });

  it("computes and resolves Julian dates", () => {
    expect(dayOfYear("2027-06-12")).toBe(163);
    expect(dayOfYear("2028-12-31")).toBe(366);
    expect(resolveJulianDate(163, new Date("2027-06-01T00:00:00Z"))).toBe("2027-06-12");
    // early-January flight seen in late December resolves to next year
    expect(resolveJulianDate(3, new Date("2027-12-20T00:00:00Z"))).toBe("2028-01-03");
  });
});
