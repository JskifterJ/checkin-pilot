import { getAirlineRule } from "../domain/airlines";
import { computeCheckinSchedule } from "../domain/schedule";
import type { Booking, CheckInPrefs } from "../domain/types";
import type { Notifier } from "../notify/notifier";
import type { AirlineAdapter, CheckInContext, CheckInResult } from "./types";

/**
 * The safe default for every airline: no request to any airline system. At
 * the moment check-in opens we alert the user with a one-tap link to the
 * airline's own check-in page. For SWISS / Lufthansa, which check passengers
 * in for free, we instead tell the user to rely on (or enable) that feature.
 */
export class ManualReminderAdapter implements AirlineAdapter {
  readonly id = "manual-reminder";
  constructor(private readonly notifier: Notifier) {}

  async checkIn(booking: Booking, prefs: CheckInPrefs, ctx: CheckInContext): Promise<CheckInResult> {
    const flight = booking.flights[ctx.flightIndex];
    if (!flight) throw new Error(`Booking ${booking.pnr} has no flight #${ctx.flightIndex}`);
    const rule = getAirlineRule(booking.airline);
    const schedule = computeCheckinSchedule(flight, rule, { hasPaidSeat: prefs.hasPaidSeat, now: ctx.now });

    if (schedule.status === "closed") {
      return {
        status: "failed",
        bcbp: [],
        seats: [],
        error: { code: "WINDOW_CLOSED", message: "Online check-in has closed", retryable: false },
      };
    }

    const route = `${flight.flightNo} ${flight.from}-${flight.to}`;
    const native = rule.nativeAutoCheckIn === "free";
    const results = await this.notifier.notify({
      kind: native ? "useAirlineAutoCheckin" : "checkinOpen",
      to: prefs.contact,
      subject: native
        ? `${rule.name} checks you in for free: ${route}`
        : schedule.status === "open"
          ? ctx.reminderKind === "lastCall" || ctx.reminderKind === "finalCall"
            ? `Last call: check in now for ${route}`
            : `Check-in is open now: ${route}`
          : `Check-in for ${route} opens ${schedule.opensAtLocal}`,
      text: native
        ? `${rule.name} offers free automatic check-in. Make sure it is switched on for booking ${booking.pnr}: ${rule.checkInUrl}`
        : `Booking ${booking.pnr} (${booking.lastName}). Check in before ${schedule.closesAtUtc} UTC to avoid ` +
          `airport fees (${rule.airportFeeNote}). Tap to check in: ${rule.checkInUrl}`,
      deepLink: rule.checkInUrl,
      dedupeKey: `${booking.airline}:${booking.pnr}:${ctx.flightIndex}:${native ? "native" : (ctx.reminderKind ?? schedule.status)}`,
    });

    if (results.length > 0 && !results.some((r) => r.ok)) {
      return {
        status: "failed",
        bcbp: [],
        seats: [],
        error: { code: "NOTIFY_FAILED", message: results.map((r) => r.error).join("; "), retryable: true },
      };
    }
    return { status: native ? "nativeAutoCheckin" : "reminderSent", bcbp: [], seats: [] };
  }
}
