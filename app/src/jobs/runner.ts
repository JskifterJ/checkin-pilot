import { getAirlineRule } from "../domain/airlines";
import { computeCheckinSchedule } from "../domain/schedule";
import type { AirlineCode, Booking, CheckInPrefs } from "../domain/types";
import type { ManualReminderAdapter } from "../adapters/manualReminder";
import type { AirlineAdapter, CheckInResult } from "../adapters/types";
import type { Notifier } from "../notify/notifier";
import type { Job, JobQueue } from "./queue";

export interface StoredBooking {
  id: string;
  booking: Booking;
  prefs: CheckInPrefs;
}

/**
 * Turns a booking into jobs:
 *  - airlines with free native auto check-in (SWISS, Lufthansa): one reminder at
 *    window open telling the user to rely on the airline's feature;
 *  - everyone else: a "checkin" job at the exact opening instant plus reminder
 *    jobs (nudge, lastCall, finalCall) that are cancelled if check-in succeeds.
 * Jobs in the past are skipped; if the window is already open, the check-in
 * job runs immediately.
 */
export function planJobs(stored: StoredBooking, now: Date): Job[] {
  const { booking, prefs } = stored;
  const rule = getAirlineRule(booking.airline);
  const jobs: Job[] = [];
  booking.flights.forEach((flight, flightIndex) => {
    const s = computeCheckinSchedule(flight, rule, { hasPaidSeat: prefs.hasPaidSeat, now });
    if (s.status === "closed") return;
    const base = { bookingId: stored.id, flightIndex, attempts: 0 };
    const openAt = s.status === "open" ? now.toISOString() : s.opensAtUtc;
    if (rule.nativeAutoCheckIn === "free") {
      jobs.push({ ...base, id: `${stored.id}:${flightIndex}:native`, type: "reminder", reminderKind: "native", runAtUtc: openAt });
      return;
    }
    jobs.push({ ...base, id: `${stored.id}:${flightIndex}:checkin`, type: "checkin", runAtUtc: openAt });
    for (const r of s.reminders) {
      if (r.kind === "open") continue; // covered by the checkin job (falls back to a reminder)
      jobs.push({ ...base, id: `${stored.id}:${flightIndex}:${r.kind}`, type: "reminder", reminderKind: r.kind, runAtUtc: r.atUtc });
    }
  });
  return jobs;
}

export interface RunnerDeps {
  queue: JobQueue;
  bookings: { get(id: string): Promise<StoredBooking | undefined> };
  /** Automated adapters by airline. Empty in the MVP: everything uses the reminder flow. */
  automated: Partial<Record<AirlineCode, AirlineAdapter>>;
  reminder: ManualReminderAdapter;
  notifier: Notifier;
  /** Builds Wallet passes for a successful check-in (pkpass buffers). Optional. */
  buildPasses?: (stored: StoredBooking, flightIndex: number, bcbp: string[]) => Promise<Buffer[]>;
  maxAttempts?: number;
  retryDelayMs?: number;
}

export class CheckinRunner {
  readonly log: Array<{ jobId: string; adapter: string; result: CheckInResult }> = [];
  constructor(private readonly deps: RunnerDeps) {}

  async handle(job: Job, now: Date): Promise<void> {
    const stored = await this.deps.bookings.get(job.bookingId);
    if (!stored) return; // booking deleted: drop job
    const ctx = { flightIndex: job.flightIndex, now, reminderKind: job.reminderKind };

    if (job.type === "reminder") {
      this.record(job, this.deps.reminder.id, await this.deps.reminder.checkIn(stored.booking, stored.prefs, ctx));
      return;
    }

    const adapter = this.deps.automated[stored.booking.airline];
    if (!adapter) {
      this.record(job, this.deps.reminder.id, await this.deps.reminder.checkIn(stored.booking, stored.prefs, { ...ctx, reminderKind: "open" }));
      return;
    }

    let result: CheckInResult;
    try {
      result = await adapter.checkIn(stored.booking, stored.prefs, ctx);
    } catch (e) {
      result = { status: "failed", bcbp: [], seats: [], error: { code: "UNKNOWN", message: String(e), retryable: true } };
    }
    this.record(job, adapter.id, result);

    if (result.status === "checkedIn") {
      await this.deps.queue.cancelWhere((j) => j.bookingId === job.bookingId && j.flightIndex === job.flightIndex && j.type === "reminder");
      const passes = this.deps.buildPasses ? await this.deps.buildPasses(stored, job.flightIndex, result.bcbp) : [];
      const flight = stored.booking.flights[job.flightIndex]!;
      await this.deps.notifier.notify({
        kind: "checkedIn",
        to: stored.prefs.contact,
        subject: `You're checked in: ${flight.flightNo} ${flight.from}-${flight.to}`,
        text: `Seats: ${result.seats.map((s) => `${s.passenger} ${s.seat}`).join(", ") || "assigned at gate"}. ` +
          `Keep the airline's boarding pass as your primary document.`,
        attachments: passes.map((content, i) => ({ filename: `boarding-pass-${i + 1}.pkpass`, contentType: "application/vnd.apple.pkpass", content })),
        dedupeKey: `${job.bookingId}:${job.flightIndex}:checkedIn`,
      });
      return;
    }

    const maxAttempts = this.deps.maxAttempts ?? 3;
    if (result.error?.retryable && job.attempts + 1 < maxAttempts) {
      await this.deps.queue.enqueue({
        ...job,
        id: `${job.id}:retry${job.attempts + 1}`,
        attempts: job.attempts + 1,
        runAtUtc: new Date(now.getTime() + (this.deps.retryDelayMs ?? 60_000)).toISOString(),
      });
      return;
    }
    // Not supported, not retryable, or out of attempts: the user must not miss the window.
    this.record(job, this.deps.reminder.id, await this.deps.reminder.checkIn(stored.booking, stored.prefs, { ...ctx, reminderKind: "open" }));
  }

  private record(job: Job, adapter: string, result: CheckInResult) {
    this.log.push({ jobId: job.id, adapter, result });
  }
}
