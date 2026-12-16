import type { Booking, CheckInPrefs } from "../domain/types";

export type CheckInStatus =
  /** Boarding passes obtained. */
  | "checkedIn"
  /** We told the user to check in themselves (reminder flow). */
  | "reminderSent"
  /** The airline does it for free; we told the user how to switch it on. */
  | "nativeAutoCheckin"
  /** Adapter exists but may not run (e.g. ToS not cleared). */
  | "notSupported"
  | "tooEarly"
  | "failed";

export interface SeatAssignment {
  passenger: string;
  flightNo: string;
  seat: string;
}

export interface CheckInError {
  code: "TOS_NOT_CLEARED" | "WINDOW_NOT_OPEN" | "WINDOW_CLOSED" | "APIS_REQUIRED" | "AIRLINE_ERROR" | "NOTIFY_FAILED" | "UNKNOWN";
  message: string;
  /** Whether the job runner should retry (with backoff) before falling back to a reminder. */
  retryable: boolean;
}

export interface CheckInResult {
  status: CheckInStatus;
  /** One IATA BCBP string per passenger per flight, byte-identical to the airline's. */
  bcbp: string[];
  seats: SeatAssignment[];
  error?: CheckInError;
}

export interface CheckInContext {
  /** Index into booking.flights; check-in is per flight. */
  flightIndex: number;
  now: Date;
  /** Set when the job runner calls for a scheduled reminder ("open", "nudge", "lastCall", "finalCall"). */
  reminderKind?: string;
}

export interface AirlineAdapter {
  readonly id: string;
  checkIn(booking: Booking, prefs: CheckInPrefs, ctx: CheckInContext): Promise<CheckInResult>;
}
