import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ManualReminderAdapter } from "../src/adapters/manualReminder";
import { EasyJetAdapter } from "../src/adapters/easyjet";
import type { AirlineAdapter } from "../src/adapters/types";
import { InMemoryJobQueue } from "../src/jobs/queue";
import { CheckinRunner, planJobs, type StoredBooking } from "../src/jobs/runner";
import { ConsolePushTransport, ConsoleTransport, Notifier } from "../src/notify/notifier";
import type { Booking } from "../src/domain/types";

const easyJetBooking: Booking = {
  airline: "U2",
  pnr: "TST4QZ7",
  lastName: "Testperson",
  passengers: [{ firstName: "Alex", lastName: "Testperson" }],
  flights: [{ flightNo: "U2 1418", from: "BSL", to: "LGW", departureLocal: "2027-06-12T07:05", departureTz: "Europe/Paris" }],
};
const swissBooking: Booking = {
  airline: "LX",
  pnr: "TSTLX1",
  lastName: "Example",
  passengers: [{ firstName: "Sam", lastName: "Example" }],
  flights: [{ flightNo: "LX 1234", from: "ZRH", to: "LHR", departureLocal: "2027-06-12T09:00", departureTz: "Europe/Zurich" }],
};
const prefs = { contact: { email: "alex.testperson@example.org", pushTokens: ["dev-token"] } };

function setup(automated: Record<string, AirlineAdapter> = {}) {
  const email = new ConsoleTransport(() => {});
  const push = new ConsolePushTransport(() => {});
  const notifier = new Notifier({ email, push });
  const queue = new InMemoryJobQueue();
  const store = new Map<string, StoredBooking>();
  const runner = new CheckinRunner({
    queue,
    bookings: { get: async (id) => store.get(id) },
    automated,
    reminder: new ManualReminderAdapter(notifier),
    notifier,
    buildPasses: async (_s, _i, bcbp) => bcbp.map((b) => Buffer.from(`fake-pkpass:${b}`)),
  });
  const add = async (id: string, booking: Booking, now: Date) => {
    const stored = { id, booking, prefs };
    store.set(id, stored);
    for (const job of planJobs(stored, now)) await queue.enqueue(job);
  };
  return { email, push, queue, runner, add, run: (now: Date) => queue.runDue(now, (j) => runner.handle(j, now)) };
}

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSpy = vi.fn(() => Promise.reject(new Error("network disabled in tests")));
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => vi.unstubAllGlobals());

describe("planJobs", () => {
  it("plans a check-in job at the exact opening instant plus reminders", () => {
    const jobs = planJobs({ id: "b1", booking: easyJetBooking, prefs }, new Date("2027-01-01T00:00:00Z"));
    expect(jobs.map((j) => [j.type, j.reminderKind ?? "-", j.runAtUtc])).toEqual([
      ["checkin", "-", "2027-05-13T05:05:00.000Z"],
      ["reminder", "nudge", "2027-06-11T05:05:00.000Z"],
      ["reminder", "lastCall", "2027-06-12T01:05:00.000Z"],
      ["reminder", "finalCall", "2027-06-12T02:35:00.000Z"],
    ]);
  });

  it("plans one 'use the airline's free auto check-in' reminder for SWISS", () => {
    const jobs = planJobs({ id: "b2", booking: swissBooking, prefs }, new Date("2027-01-01T00:00:00Z"));
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ type: "reminder", reminderKind: "native", runAtUtc: "2027-06-11T08:00:00.000Z" });
  });

  it("runs immediately when the window is already open, and plans nothing when closed", () => {
    const now = new Date("2027-06-01T00:00:00Z");
    expect(planJobs({ id: "b", booking: easyJetBooking, prefs }, now)[0]!.runAtUtc).toBe(now.toISOString());
    expect(planJobs({ id: "b", booking: easyJetBooking, prefs }, new Date("2027-06-12T04:00:00Z"))).toEqual([]);
  });
});

describe("CheckinRunner + in-memory queue", () => {
  it("nothing runs before the window opens; at opening the user gets a 'check-in is open' alert", async () => {
    const t = setup();
    await t.add("b1", easyJetBooking, new Date("2027-01-01T00:00:00Z"));
    expect(await t.run(new Date("2027-05-13T05:04:59Z"))).toHaveLength(0);
    const ran = await t.run(new Date("2027-05-13T05:05:00Z"));
    expect(ran.map((j) => j.type)).toEqual(["checkin"]);
    expect(t.email.outbox).toHaveLength(1);
    expect(t.email.outbox[0]).toMatchObject({ kind: "checkinOpen", subject: "Check-in is open now: U2 1418 BSL-LGW" });
    expect(t.email.outbox[0]!.deepLink).toMatch(/^https:\/\/www\.easyjet\.com\//);
    expect(t.push.outbox).toHaveLength(1);
  });

  it("sends every reminder once, in order, and last-call wording near the close", async () => {
    const t = setup();
    await t.add("b1", easyJetBooking, new Date("2027-01-01T00:00:00Z"));
    await t.run(new Date("2027-06-12T03:00:00Z"));
    expect(t.email.outbox.map((n) => n.subject)).toEqual([
      "Check-in is open now: U2 1418 BSL-LGW",
      "Check-in is open now: U2 1418 BSL-LGW",
      "Last call: check in now for U2 1418 BSL-LGW",
      "Last call: check in now for U2 1418 BSL-LGW",
    ]);
    expect(await t.queue.pending()).toEqual([]);
  });

  it("SWISS bookings get a pointer to the airline's free feature, not a check-in", async () => {
    const t = setup();
    await t.add("b2", swissBooking, new Date("2027-01-01T00:00:00Z"));
    await t.run(new Date("2027-06-11T08:00:00Z"));
    expect(t.email.outbox[0]).toMatchObject({ kind: "useAirlineAutoCheckin" });
    expect(t.email.outbox[0]!.subject).toMatch(/SWISS checks you in for free/);
  });

  it("easyJet stub never touches the network and falls back to the reminder", async () => {
    const t = setup({ U2: new EasyJetAdapter() });
    await t.add("b1", easyJetBooking, new Date("2027-01-01T00:00:00Z"));
    await t.run(new Date("2027-05-13T05:05:00Z"));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(t.runner.log.map((l) => [l.adapter, l.result.status, l.result.error?.code])).toEqual([
      ["easyjet-stub", "notSupported", "TOS_NOT_CLEARED"],
      ["manual-reminder", "reminderSent", undefined],
    ]);
    expect(t.email.outbox).toHaveLength(1);
  });

  it("on success: cancels reminders, attaches Wallet passes, notifies once", async () => {
    const fake: AirlineAdapter = {
      id: "fake-success",
      checkIn: async () => ({
        status: "checkedIn",
        bcbp: ["M1TESTPERSON/ALEX     EZX9Q2K BSLLGWU2 1418 163Y012A0042 100"],
        seats: [{ passenger: "Alex Testperson", flightNo: "U2 1418", seat: "12A" }],
      }),
    };
    const t = setup({ U2: fake });
    await t.add("b1", easyJetBooking, new Date("2027-01-01T00:00:00Z"));
    await t.run(new Date("2027-05-13T05:05:00Z"));
    expect(await t.queue.pending()).toEqual([]);
    expect(t.email.outbox).toHaveLength(1);
    expect(t.email.outbox[0]!.kind).toBe("checkedIn");
    expect(t.email.outbox[0]!.attachments?.[0]?.contentType).toBe("application/vnd.apple.pkpass");
  });

  it("retries retryable failures, then falls back to a reminder", async () => {
    const flaky: AirlineAdapter = {
      id: "flaky",
      checkIn: async () => ({ status: "failed", bcbp: [], seats: [], error: { code: "AIRLINE_ERROR", message: "503", retryable: true } }),
    };
    const t = setup({ U2: flaky });
    await t.add("b1", easyJetBooking, new Date("2027-01-01T00:00:00Z"));
    await t.run(new Date("2027-05-13T05:05:00Z"));
    await t.run(new Date("2027-05-13T05:06:00Z"));
    await t.run(new Date("2027-05-13T05:07:00Z"));
    expect(t.runner.log.filter((l) => l.adapter === "flaky")).toHaveLength(3);
    expect(t.runner.log.at(-1)!.adapter).toBe("manual-reminder");
    expect(t.email.outbox).toHaveLength(1);
  });
});

describe("Notifier", () => {
  it("deduplicates by key and reports transport errors without throwing", async () => {
    const ok = new ConsoleTransport(() => {});
    const n = new Notifier({ email: ok });
    const msg = { kind: "checkinOpen" as const, to: { email: "x@example.org" }, subject: "s", text: "t", dedupeKey: "k1" };
    await n.notify(msg);
    await n.notify(msg);
    expect(ok.outbox).toHaveLength(1);

    const broken = new Notifier({ email: { channel: "email", send: async () => { throw new Error("down"); } } });
    expect(await broken.notify({ ...msg, dedupeKey: "k2" })).toEqual([{ channel: "email", ok: false, error: "down" }]);
  });
});
