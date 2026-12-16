import { describe, expect, it } from "vitest";
import { computeCheckinSchedule, departureUtc } from "../src/domain/schedule";
import { AIRLINE_RULES } from "../src/domain/airlines";
import type { Flight } from "../src/domain/types";

const flight = (over: Partial<Flight> = {}): Flight => ({
  flightNo: "U2 1418",
  from: "BSL",
  to: "LGW",
  departureLocal: "2027-06-12T07:05",
  departureTz: "Europe/Paris",
  ...over,
});

describe("departureUtc", () => {
  it("converts local summer time to UTC", () => {
    expect(departureUtc(flight()).toISO()).toBe("2027-06-12T05:05:00.000Z");
  });

  it("converts local winter time to UTC", () => {
    expect(departureUtc(flight({ departureLocal: "2027-01-12T07:05" })).toISO()).toBe(
      "2027-01-12T06:05:00.000Z",
    );
  });

  it("rejects a non-existent local time (DST gap)", () => {
    // 2027-03-28 02:30 does not exist in Europe/Zurich (clocks jump 02:00 -> 03:00).
    expect(() =>
      departureUtc(flight({ departureLocal: "2027-03-28T02:30", departureTz: "Europe/Zurich" })),
    ).toThrow(/does not exist/);
  });

  it("rejects an unknown time zone", () => {
    expect(() => departureUtc(flight({ departureTz: "Mars/Olympus" }))).toThrow(/time zone/);
  });

  it("rejects malformed local timestamps", () => {
    expect(() => departureUtc(flight({ departureLocal: "12/06/2027 07:05" }))).toThrow();
  });
});

describe("computeCheckinSchedule", () => {
  it("easyJet opens exactly 30 x 24h before departure and closes 2h before", () => {
    const s = computeCheckinSchedule(flight(), AIRLINE_RULES.U2);
    expect(s.departureUtc).toBe("2027-06-12T05:05:00.000Z");
    expect(s.opensAtUtc).toBe("2027-05-13T05:05:00.000Z");
    expect(s.closesAtUtc).toBe("2027-06-12T03:05:00.000Z");
  });

  it("uses elapsed hours across a DST change (window spans the spring switch)", () => {
    // Departure Mon 2027-03-29 07:00 Zurich (CEST, UTC+2) = 05:00Z.
    // SWISS opens 23h earlier = 2027-03-28T06:00Z, which is 08:00 CEST local.
    const s = computeCheckinSchedule(
      flight({ flightNo: "LX 1234", from: "ZRH", departureLocal: "2027-03-29T07:00", departureTz: "Europe/Zurich" }),
      AIRLINE_RULES.LX,
    );
    expect(s.departureUtc).toBe("2027-03-29T05:00:00.000Z");
    expect(s.opensAtUtc).toBe("2027-03-28T06:00:00.000Z");
    expect(s.opensAtLocal).toBe("2027-03-28T08:00:00.000+02:00");
  });

  it("Wizz opens 24h before by default and 30 days before with a paid seat", () => {
    const f = flight({ flightNo: "W6 2276", from: "BSL", to: "BUD" });
    expect(computeCheckinSchedule(f, AIRLINE_RULES.W6).opensAtUtc).toBe("2027-06-11T05:05:00.000Z");
    expect(computeCheckinSchedule(f, AIRLINE_RULES.W6, { hasPaidSeat: true }).opensAtUtc).toBe(
      "2027-05-13T05:05:00.000Z",
    );
    expect(computeCheckinSchedule(f, AIRLINE_RULES.W6).closesAtUtc).toBe("2027-06-12T02:05:00.000Z");
  });

  it("a paid seat does not change airlines without a paid-seat window", () => {
    const a = computeCheckinSchedule(flight(), AIRLINE_RULES.U2);
    const b = computeCheckinSchedule(flight(), AIRLINE_RULES.U2, { hasPaidSeat: true });
    expect(b.opensAtUtc).toBe(a.opensAtUtc);
  });

  it("handles a departure from a non-European zone (Tenerife-like Atlantic/Canary)", () => {
    const s = computeCheckinSchedule(
      flight({ from: "TFS", departureLocal: "2027-12-20T18:30", departureTz: "Atlantic/Canary" }),
      AIRLINE_RULES.FR,
    );
    expect(s.departureUtc).toBe("2027-12-20T18:30:00.000Z");
    expect(s.opensAtUtc).toBe("2027-12-19T18:30:00.000Z");
    expect(s.closesAtUtc).toBe("2027-12-20T16:30:00.000Z");
  });

  it("produces ordered reminders: open, 24h nudge, last call, final call", () => {
    const s = computeCheckinSchedule(flight(), AIRLINE_RULES.U2);
    expect(s.reminders.map((r) => r.kind)).toEqual(["open", "nudge", "lastCall", "finalCall"]);
    expect(s.reminders.map((r) => r.atUtc)).toEqual([
      "2027-05-13T05:05:00.000Z", // open
      "2027-06-11T05:05:00.000Z", // departure - 24h
      "2027-06-12T01:05:00.000Z", // close - 2h
      "2027-06-12T02:35:00.000Z", // close - 30 min
    ]);
  });

  it("drops the nudge when the window opens less than 24h before departure", () => {
    const s = computeCheckinSchedule(flight({ flightNo: "W6 2276" }), AIRLINE_RULES.W6);
    expect(s.reminders.map((r) => r.kind)).toEqual(["open", "lastCall", "finalCall"]);
  });

  it("drops reminders that are already in the past and flags an open window", () => {
    const now = new Date("2027-06-12T01:30:00Z");
    const s = computeCheckinSchedule(flight(), AIRLINE_RULES.U2, { now });
    expect(s.status).toBe("open");
    expect(s.reminders.map((r) => r.kind)).toEqual(["finalCall"]);
  });

  it("reports a closed window", () => {
    const s = computeCheckinSchedule(flight(), AIRLINE_RULES.U2, { now: new Date("2027-06-12T04:00:00Z") });
    expect(s.status).toBe("closed");
    expect(s.reminders).toEqual([]);
  });

  it("reports not-yet-open and carries rule uncertainty through", () => {
    const s = computeCheckinSchedule(
      flight({ flightNo: "LX 1234", departureTz: "Europe/Zurich" }),
      AIRLINE_RULES.LX,
      { now: new Date("2027-01-01T00:00:00Z") },
    );
    expect(s.status).toBe("notYetOpen");
    expect(s.uncertain).toContain("closes");
  });
});
