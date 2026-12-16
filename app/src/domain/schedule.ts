import { DateTime, Duration } from "luxon";
import type { AirlineRule } from "./airlines";
import type { Flight } from "./types";

export type ReminderKind = "open" | "nudge" | "lastCall" | "finalCall";

export interface Reminder {
  kind: ReminderKind;
  atUtc: string;
}

export interface CheckinSchedule {
  flightNo: string;
  departureUtc: string;
  opensAtUtc: string;
  /** Opening time in the origin airport's zone, for user-facing copy. */
  opensAtLocal: string;
  closesAtUtc: string;
  status: "notYetOpen" | "open" | "closed";
  reminders: Reminder[];
  uncertain: AirlineRule["uncertain"];
}

export interface ScheduleOptions {
  hasPaidSeat?: boolean;
  now?: Date;
}

const LOCAL_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/**
 * Departure instant in UTC. Throws on malformed input, unknown zones and local
 * times that do not exist (DST gaps) rather than silently shifting them,
 * because a 1h error here means a missed check-in.
 */
export function departureUtc(flight: Flight): DateTime {
  if (!LOCAL_ISO.test(flight.departureLocal)) {
    throw new Error(`departureLocal must be YYYY-MM-DDTHH:mm, got "${flight.departureLocal}"`);
  }
  const local = DateTime.fromISO(flight.departureLocal, { zone: flight.departureTz });
  if (!local.isValid) {
    throw new Error(`Invalid departure (${local.invalidExplanation ?? "unknown"}); check time zone "${flight.departureTz}"`);
  }
  // Luxon moves non-existent wall-clock times forward; detect that round-trip mismatch.
  if (local.toFormat("yyyy-MM-dd'T'HH:mm") !== flight.departureLocal.slice(0, 16)) {
    throw new Error(`Local time ${flight.departureLocal} does not exist in ${flight.departureTz} (DST gap)`);
  }
  return local.toUTC();
}

/**
 * Computes when online check-in opens and closes for one flight, plus the
 * reminder times for the "check-in is open" alert flow.
 *
 * Offsets are elapsed hours before departure (not wall-clock days), which is
 * how airlines state "opens 24 hours before". Across a DST change the local
 * wall-clock opening time therefore differs from the departure time by one hour.
 *
 * Reminders (all in UTC, only future ones are returned):
 *  - open:      the moment check-in opens
 *  - nudge:     24h before departure, only if the window opened earlier than that
 *  - lastCall:  2h before online check-in closes
 *  - finalCall: 30 min before online check-in closes
 */
export function computeCheckinSchedule(
  flight: Flight,
  rule: AirlineRule,
  opts: ScheduleOptions = {},
): CheckinSchedule {
  const dep = departureUtc(flight);
  const opensHours =
    opts.hasPaidSeat && rule.opensBeforeHoursWithPaidSeat !== undefined
      ? rule.opensBeforeHoursWithPaidSeat
      : rule.opensBeforeHours;

  const opens = dep.minus(Duration.fromObject({ hours: opensHours }));
  const closes = dep.minus(Duration.fromObject({ hours: rule.closesBeforeHours }));

  const candidates: Array<{ kind: ReminderKind; at: DateTime }> = [{ kind: "open", at: opens }];
  const nudge = dep.minus({ hours: 24 });
  if (nudge > opens && nudge < closes) candidates.push({ kind: "nudge", at: nudge });
  const lastCall = closes.minus({ hours: 2 });
  if (lastCall > opens) candidates.push({ kind: "lastCall", at: lastCall });
  const finalCall = closes.minus({ minutes: 30 });
  if (finalCall > opens) candidates.push({ kind: "finalCall", at: finalCall });

  const now = opts.now ? DateTime.fromJSDate(opts.now).toUTC() : undefined;
  const status: CheckinSchedule["status"] =
    !now || now < opens ? "notYetOpen" : now < closes ? "open" : "closed";

  const reminders = candidates
    .filter((c) => !now || c.at > now)
    .sort((a, b) => a.at.toMillis() - b.at.toMillis())
    .map((c) => ({ kind: c.kind, atUtc: c.at.toUTC().toISO()! }));

  return {
    flightNo: flight.flightNo,
    departureUtc: dep.toISO()!,
    opensAtUtc: opens.toUTC().toISO()!,
    opensAtLocal: opens.setZone(flight.departureTz).toISO()!,
    closesAtUtc: closes.toUTC().toISO()!,
    status,
    reminders,
    uncertain: [...rule.uncertain],
  };
}
