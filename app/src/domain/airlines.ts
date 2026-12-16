import type { AirlineCode } from "./types";

/**
 * Online check-in windows per airline, in hours before scheduled departure.
 *
 * Source: docs/research.md §2.1 (desk research, 2026-12-16). Every value that
 * research.md does not state, or where sources conflict, is listed in
 * `uncertain` and must be verified in the technical spike before we promise a
 * guarantee on that airline.
 */
export interface AirlineRule {
  code: AirlineCode;
  name: string;
  /** Default opening, hours before departure (free / random-seat case). */
  opensBeforeHours: number;
  /** Earlier opening when the passenger bought a seat (Ryanair, Wizz). */
  opensBeforeHoursWithPaidSeat?: number;
  /** Online check-in closes this many hours before departure. */
  closesBeforeHours: number;
  /** The airline checks passengers in itself, free (SWISS, Lufthansa Schengen). */
  nativeAutoCheckIn: "free" | "paid" | "none";
  /** Approximate airport desk fee per passenger, for messaging only. */
  airportFeeNote: string;
  /** Field names whose values are not confirmed (see `notes`). */
  uncertain: Array<"opens" | "opensWithPaidSeat" | "closes">;
  notes: string[];
  /** Where we send users to check in themselves (ManualReminderAdapter). To be verified. */
  checkInUrl: string;
}

export const AIRLINE_RULES: Record<AirlineCode, AirlineRule> = {
  U2: {
    code: "U2",
    name: "easyJet",
    opensBeforeHours: 30 * 24,
    closesBeforeHours: 2,
    nativeAutoCheckIn: "none",
    airportFeeNote: "Unclear: TPG says free at desk, a 2022 chart lists GBP 55",
    uncertain: [],
    notes: ["30 days / 2h per easyJet help centre (research.md §2.1)."],
    checkInUrl: "https://www.easyjet.com/en/manage-bookings",
  },
  W6: {
    code: "W6",
    name: "Wizz Air",
    opensBeforeHours: 24,
    opensBeforeHoursWithPaidSeat: 30 * 24,
    closesBeforeHours: 3,
    nativeAutoCheckIn: "paid",
    airportFeeNote: "About EUR 30-50 per passenger at the desk; varies by airport",
    uncertain: [],
    notes: [
      "24h with random seat, 30 days with paid seat, closes 3h (research.md §2.1).",
      "Wizz sells its own Auto Check-in from ~EUR 1.50; AirHelp says it runs ~50h out (unverified).",
    ],
    checkInUrl: "https://wizzair.com/en-gb/check-in",
  },
  FR: {
    code: "FR",
    name: "Ryanair",
    opensBeforeHours: 24,
    opensBeforeHoursWithPaidSeat: 60 * 24,
    closesBeforeHours: 2,
    nativeAutoCheckIn: "none",
    airportFeeNote: "EUR/GBP 55 per passenger (EUR 30 from Spain, EUR 40 from Austria)",
    uncertain: [],
    notes: [
      "Reminder-only ('Ryanair guard') until legal opinion + spike (research.md §3.2, §6).",
      "Airport desk closes 40 min before departure; a 60 min claim from Nov 2026 is unverified.",
    ],
    checkInUrl: "https://www.ryanair.com/gb/en/check-in",
  },
  VY: {
    code: "VY",
    name: "Vueling",
    opensBeforeHours: 24,
    closesBeforeHours: 50 / 60,
    nativeAutoCheckIn: "none",
    airportFeeNote: "Not checked (research.md §2.1)",
    uncertain: ["opens"],
    notes: [
      "Opening depends on fare: Basic 24h (15 days with a paid seat), Fly/Fly Grande right after booking, Club 7 days (research.md §2.1).",
      "24h used because every fare is open by then. Online check-in closes 50 min before departure (official, with exceptions).",
    ],
    checkInUrl: "https://www.vueling.com/en/manage-your-booking",
  },
  LX: {
    code: "LX",
    name: "SWISS",
    opensBeforeHours: 23,
    closesBeforeHours: 1,
    nativeAutoCheckIn: "free",
    airportFeeNote: "Free",
    uncertain: ["closes"],
    notes: [
      "Opens 23h (research.md). Online close time NOT in research.md: 1h is a placeholder.",
      "SWISS checks passengers in automatically for free: point users to it instead of automating.",
    ],
    checkInUrl: "https://www.swiss.com/ch/en/fly/check-in/online-check-in",
  },
  LH: {
    code: "LH",
    name: "Lufthansa",
    opensBeforeHours: 23,
    closesBeforeHours: 1,
    nativeAutoCheckIn: "free",
    airportFeeNote: "Free",
    uncertain: ["closes"],
    notes: [
      "Opens 23h (research.md). Online close time NOT in research.md: 1h is a placeholder.",
      "Free automatic check-in on Schengen flights: point users to it instead of automating.",
    ],
    checkInUrl: "https://www.lufthansa.com/ch/en/automatic-check-in",
  },
  WK: {
    code: "WK",
    name: "Edelweiss",
    opensBeforeHours: 23,
    closesBeforeHours: 1,
    nativeAutoCheckIn: "none",
    airportFeeNote: "Free",
    uncertain: ["opens"],
    notes: [
      "Edelweiss site says 23h, Lufthansa Group page says 30h (research.md §2.1). 23h used (later = safer).",
      "LX-numbered Edelweiss flights use SWISS automatic check-in.",
    ],
    checkInUrl: "https://www.flyedelweiss.com/fr/en/fly/at-the-airport/check-in/online-check-in.html",
  },
};

export function getAirlineRule(code: AirlineCode): AirlineRule {
  const rule = AIRLINE_RULES[code];
  if (!rule) throw new Error(`No check-in rule for airline ${code}`);
  return rule;
}

export function isSupportedAirline(code: string): code is AirlineCode {
  return Object.prototype.hasOwnProperty.call(AIRLINE_RULES, code);
}
