export type JobType = "checkin" | "reminder";

export interface Job {
  id: string;
  type: JobType;
  bookingId: string;
  flightIndex: number;
  reminderKind?: string;
  /** ISO UTC instant at which the job should run. */
  runAtUtc: string;
  attempts: number;
}

/**
 * Port for delayed jobs. Production implementation (see docs/job-runner.md):
 * Upstash QStash publish with a not-before timestamp to a Vercel function,
 * plus a cron sweeper that re-enqueues anything beyond QStash's max delay.
 */
export interface JobQueue {
  enqueue(job: Job): Promise<void>;
  cancel(jobId: string): Promise<void>;
  cancelWhere(pred: (job: Job) => boolean): Promise<number>;
  pending(): Promise<Job[]>;
}

/** In-memory queue with a manual clock, for tests and local dev. */
export class InMemoryJobQueue implements JobQueue {
  private jobs = new Map<string, Job>();

  async enqueue(job: Job) {
    this.jobs.set(job.id, { ...job });
  }
  async cancel(jobId: string) {
    this.jobs.delete(jobId);
  }
  async cancelWhere(pred: (job: Job) => boolean) {
    let n = 0;
    for (const [id, job] of this.jobs) if (pred(job)) (this.jobs.delete(id), n++);
    return n;
  }
  async pending() {
    return [...this.jobs.values()].sort((a, b) => a.runAtUtc.localeCompare(b.runAtUtc));
  }

  /**
   * Runs every job due at `now`, oldest first. A job is removed before its
   * handler runs (at-most-once here; production is at-least-once, so handlers
   * must be idempotent — notifications carry a dedupeKey).
   */
  async runDue(now: Date, handler: (job: Job) => Promise<void>): Promise<Job[]> {
    const ran: Job[] = [];
    for (;;) {
      const due = (await this.pending()).filter((j) => Date.parse(j.runAtUtc) <= now.getTime());
      const next = due[0];
      if (!next) return ran;
      this.jobs.delete(next.id);
      await handler(next);
      ran.push(next);
    }
  }
}
