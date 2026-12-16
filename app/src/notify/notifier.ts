import type { DeliveryResult, EmailTransport, Notification, PushTransport } from "./types";

/** Dev transport: logs instead of sending and keeps an in-memory outbox for tests. */
export class ConsoleTransport implements EmailTransport {
  readonly channel = "email" as const;
  readonly outbox: Notification[] = [];
  constructor(private readonly log: (line: string) => void = console.log) {}

  async send(n: Notification): Promise<DeliveryResult> {
    this.outbox.push(n);
    this.log(`[email:dev] to=${n.to.email ?? "-"} kind=${n.kind} subject="${n.subject}" link=${n.deepLink ?? "-"}`);
    return { channel: "email", ok: true, id: `dev-${this.outbox.length}` };
  }
}

export class ConsolePushTransport implements PushTransport {
  readonly channel = "push" as const;
  readonly outbox: Notification[] = [];
  constructor(private readonly log: (line: string) => void = console.log) {}

  async send(n: Notification): Promise<DeliveryResult> {
    this.outbox.push(n);
    this.log(`[push:dev] tokens=${n.to.pushTokens?.length ?? 0} kind=${n.kind} "${n.subject}"`);
    return { channel: "push", ok: true, id: `dev-push-${this.outbox.length}` };
  }
}

/**
 * Fans a notification out to every channel the user has, and drops repeats
 * by `dedupeKey` (in memory here; a DB unique index in production).
 */
export class Notifier {
  private readonly sent = new Set<string>();
  constructor(private readonly transports: { email?: EmailTransport; push?: PushTransport }) {}

  async notify(n: Notification): Promise<DeliveryResult[]> {
    if (this.sent.has(n.dedupeKey)) return [];
    const results: DeliveryResult[] = [];
    if (n.to.email && this.transports.email) results.push(await this.safe(this.transports.email, n));
    if (n.to.pushTokens?.length && this.transports.push) results.push(await this.safe(this.transports.push, n));
    if (results.some((r) => r.ok)) this.sent.add(n.dedupeKey);
    return results;
  }

  private async safe(t: EmailTransport | PushTransport, n: Notification): Promise<DeliveryResult> {
    try {
      return await t.send(n);
    } catch (e) {
      return { channel: t.channel, ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
}
