import { chmodSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CheckinPilot } from "../src/core/service";
import { decryptJson, encryptJson, KeyPermissionError, loadKey } from "../src/store/crypto";
import { resolveHome } from "../src/store/paths";
import { Store } from "../src/store/store";
import { EASYJET_EML, NOW_OPEN, tempHome } from "./helpers";

let home: string;
let cleanup: () => void;
beforeEach(() => ({ home, cleanup } = tempHome()));
afterEach(() => cleanup());

const at = (iso: string) => () => new Date(iso);

describe("paths", () => {
  it("uses CHECKIN_PILOT_HOME, else ~/.checkin-pilot", () => {
    expect(resolveHome({ CHECKIN_PILOT_HOME: "/tmp/x" })).toBe("/tmp/x");
    expect(resolveHome({})).toMatch(/\.checkin-pilot$/);
  });
});

describe("Store", () => {
  it("starts empty and writes store.json with 0600 in a 0700 directory", () => {
    const dir = join(home, "nested");
    const store = new Store(dir);
    expect(store.read().bookings).toEqual([]);
    store.update((d) => (d.prefs.seat = "window"));
    expect(statSync(join(dir, "store.json")).mode & 0o777).toBe(0o600);
    expect(statSync(dir).mode & 0o777).toBe(0o700);
    expect(new Store(dir).read().prefs).toEqual({ seat: "window", zone: "any", allowPaidExtras: false });
    expect(existsSync(join(dir, "store.lock"))).toBe(false);
  });

  it("forces allowPaidExtras to false even if the file says otherwise", () => {
    const store = new Store(home);
    store.update(() => {});
    const raw = JSON.parse(readFileSync(join(home, "store.json"), "utf8"));
    raw.prefs.allowPaidExtras = true;
    writeFileSync(join(home, "store.json"), JSON.stringify(raw));
    expect(store.read().prefs.allowPaidExtras).toBe(false);
  });
});

describe("encryption", () => {
  it("round-trips and binds ciphertext to its record id", () => {
    const key = loadKey(home, {}, { create: true })!;
    const blob = encryptJson({ passportNumber: "X1234567" }, key, "tst4qz7");
    expect(JSON.stringify(blob)).not.toContain("X1234567");
    expect(decryptJson(blob, key, "tst4qz7")).toEqual({ passportNumber: "X1234567" });
    expect(() => decryptJson(blob, key, "other")).toThrow();
  });

  it("creates the key file with 0600 and refuses a key file readable by others", () => {
    loadKey(home, {}, { create: true });
    const path = join(home, "key");
    expect(statSync(path).mode & 0o777).toBe(0o600);
    chmodSync(path, 0o644);
    expect(() => loadKey(home, {}, { create: false })).toThrow(KeyPermissionError);
  });

  it("prefers CHECKIN_PILOT_KEY and validates its length", () => {
    const k = Buffer.alloc(32, 7).toString("base64");
    expect(loadKey(home, { CHECKIN_PILOT_KEY: k }, { create: true })).toEqual(Buffer.alloc(32, 7));
    expect(existsSync(join(home, "key"))).toBe(false);
    expect(() => loadKey(home, { CHECKIN_PILOT_KEY: "c2hvcnQ=" }, { create: true })).toThrow(/32 bytes/);
  });
});

describe("CheckinPilot bookings and jobs", () => {
  it("adds an e-mail booking with one job per flight and stable ids; re-adding merges", async () => {
    const pilot = new CheckinPilot({ home, now: at("2027-02-16T12:00:00Z") });
    const r = await pilot.addBookingFromEmail(readFileSync(EASYJET_EML));
    expect(r.created).toBe(true);
    expect(r.newJobs.map((j) => j.id)).toEqual(["tst4qz7-1", "tst4qz7-2"]);
    expect(r.newJobs[0]).toMatchObject({ flightNo: "U2 1418", from: "BSL", to: "LGW", mode: "agent", state: "scheduled", opensAtUtc: "2027-05-13T05:05:00.000Z" });
    const again = await pilot.addBookingFromEmail(readFileSync(EASYJET_EML));
    expect(again.created).toBe(false);
    expect(again.newJobs).toEqual([]);
    expect(pilot.listBookings().bookings).toHaveLength(1);
  });

  it("merges a manual return flight into the same booking", async () => {
    const pilot = new CheckinPilot({ home, now: at("2027-02-16T12:00:00Z") });
    await pilot.addBooking({ airline: "W6", pnr: "fak9zz", lastName: "Example", flightNo: "W6 2276", from: "BSL", to: "SKP", departureLocal: "2027-06-12T06:10" });
    const r = await pilot.addBooking({ airline: "wizz air", pnr: "FAK9ZZ", lastName: "Example", flightNo: "W62277", from: "SKP", to: "BSL", departureLocal: "2027-06-19 21:00" });
    expect(r.created).toBe(false);
    expect(r.newJobs.map((j) => [j.id, j.flightNo, j.departureLocal])).toEqual([["fak9zz-2", "W6 2277", "2027-06-19T21:00"]]);
    expect(pilot.listBookings().bookings[0]!.booking.flights).toHaveLength(2);
  });

  it("rejects bad manual input with a helpful message", async () => {
    const pilot = new CheckinPilot({ home });
    await expect(pilot.addBooking({ airline: "XX", pnr: "ABC123", lastName: "A", flightNo: "XX 1", from: "BSL", to: "LGW", departureLocal: "2027-06-12T07:05" })).rejects.toThrow(/Unknown airline/);
    await expect(pilot.addBooking({ airline: "U2", pnr: "ABC123", lastName: "A", flightNo: "U2 1", from: "XYZ", to: "LGW", departureLocal: "2027-06-12T07:05" })).rejects.toThrow(/time zone/);
    await expect(pilot.addBooking({ airline: "U2", pnr: "ABC123", lastName: "A", flightNo: "U2 1", from: "ZRH", to: "LGW", departureLocal: "2027-03-28T02:30" })).rejects.toThrow(/DST gap/);
  });

  it("marks SWISS/Lufthansa jobs native and leaves them out of due", async () => {
    const pilot = new CheckinPilot({ home, now: at("2027-06-11T09:00:00Z") });
    await pilot.addBooking({ airline: "LX", pnr: "LXTEST", lastName: "Example", flightNo: "LX 318", from: "ZRH", to: "LHR", departureLocal: "2027-06-12T07:00" });
    expect(pilot.listBookings().bookings[0]!.jobs[0]!.state).toBe("native");
    expect(pilot.dueCheckins()).toEqual([]);
    expect(pilot.dueCheckins({ includeNative: true })[0]).toMatchObject({ mode: "native", playbook: "swiss-lufthansa" });
  });

  it("lists a job as due only while its window is open", async () => {
    const now = { t: "2027-05-13T05:04:00Z" };
    const pilot = new CheckinPilot({ home, now: () => new Date(now.t) });
    await pilot.addBookingFromEmail(readFileSync(EASYJET_EML));
    expect(pilot.dueCheckins()).toEqual([]);
    now.t = new Date(NOW_OPEN).toISOString();
    const due = pilot.dueCheckins();
    expect(due.map((d) => d.jobId)).toEqual(["tst4qz7-1"]);
    expect(due[0]).toMatchObject({ playbook: "easyjet", booking: { pnr: "TST4QZ7", lastName: "Testperson" }, prefs: { allowPaidExtras: false } });
    now.t = "2027-06-12T05:06:00Z"; // outbound past its 2h cut-off; the return flight is open by now
    expect(pilot.dueCheckins().map((d) => d.jobId)).toEqual(["tst4qz7-2"]);
    expect(pilot.listBookings().bookings[0]!.jobs[0]!.state).toBe("missed");
  });

  it("stores passport data encrypted and only reveals it on request", async () => {
    const pilot = new CheckinPilot({ home, now: at(NOW_OPEN) });
    await pilot.addBookingFromEmail(readFileSync(EASYJET_EML));
    pilot.setSensitive("tst4qz7", { passportNumber: "X9876543", nationality: "CH" });
    pilot.setSensitive("TST4QZ7", { passportExpiry: "2031-01-01" });
    const raw = readFileSync(join(home, "store.json"), "utf8");
    expect(raw).not.toContain("X9876543");
    expect(JSON.stringify(pilot.listBookings())).not.toContain("X9876543");
    expect(JSON.stringify(pilot.dueCheckins())).not.toContain("X9876543");
    expect(pilot.listBookings().bookings[0]!.hasPassportOnFile).toBe(true);
    expect(pilot.revealSensitive("tst4qz7")).toEqual({ passportNumber: "X9876543", nationality: "CH", passportExpiry: "2031-01-01" });
  });

  it("sends each reminder once and the latest kind only", async () => {
    const now = { t: "2027-06-11T07:30:00Z" }; // after open + nudge (24h before)
    const pilot = new CheckinPilot({ home, now: () => new Date(now.t) });
    await pilot.addBookingFromEmail(readFileSync(EASYJET_EML));
    const first = pilot.dueReminders();
    expect(first.map((r) => [r.jobId, r.kind])).toEqual([["tst4qz7-1", "nudge"], ["tst4qz7-2", "open"]]);
    expect(pilot.dueReminders()).toEqual([]);
    now.t = "2027-06-12T01:10:00Z"; // dep 05:05Z, closes 03:05Z, last call 01:05Z
    expect(pilot.dueReminders().map((r) => r.kind)).toEqual(["lastCall"]);
  });

  it("records a problem and removes bookings with their Wallet files", async () => {
    const pilot = new CheckinPilot({ home, now: at(NOW_OPEN) });
    await pilot.addBookingFromEmail(readFileSync(EASYJET_EML));
    expect(pilot.reportProblem("tst4qz7-1", "captcha on login").state).toBe("needsUser");
    expect(pilot.dueCheckins()).toEqual([]);
    expect(pilot.removeBooking("TST4QZ7")).toEqual({ removedJobs: 2, removedFiles: 0 });
    expect(pilot.listBookings().bookings).toEqual([]);
  });
});
