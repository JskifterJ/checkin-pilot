import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DateTime } from "luxon";
import { AIRLINE_RULES, getAirlineRule, isSupportedAirline } from "../domain/airlines";
import { computeCheckinSchedule, departureUtc } from "../domain/schedule";
import type { AirlineCode, Booking, Flight, Passenger } from "../domain/types";
import { airportTz } from "../ingest/airports";
import { CARRIER_ALIASES } from "../ingest/extract";
import { parseBookingEmail } from "../ingest/parseEmail";
import { scanBoardingPass } from "../barcode/decode";
import { decodeBcbp, dayOfYear, type BcbpLeg } from "../wallet/bcbp";
import { loadWalletConfig } from "../wallet/config";
import { buildBoardingPassJson, buildUnsignedPkpass, generatePkpass } from "../wallet/pkpass";
import { decryptJson, encryptJson, loadKey } from "../store/crypto";
import { passesDir, resolveHome } from "../store/paths";
import {
  Store,
  type BoardingPassRecord,
  type BookingRecord,
  type JobRecord,
  type Prefs,
  type SensitiveData,
  type StoreData,
} from "../store/store";
import { resolveNow } from "./clock";
import { loadPlaybook, playbookIdFor, type Playbook } from "./playbooks";

export class UserError extends Error {}

export type WindowState = "notYetOpen" | "open" | "closed";
/** What a job means for the user right now. */
export type JobState = "scheduled" | "due" | "checkedIn" | "needsUser" | "missed" | "native" | "cancelled";

export interface JobView extends JobRecord {
  airline: AirlineCode;
  airlineName: string;
  pnr: string;
  window: WindowState;
  state: JobState;
  playbook: string;
}

export interface DueCheckin {
  jobId: string;
  mode: JobRecord["mode"];
  airline: { code: AirlineCode; name: string };
  playbook: string;
  checkInUrl: string;
  booking: { pnr: string; lastName: string; passengers: Passenger[] };
  flight: { flightNo: string; from: string; to: string; departureLocal: string; departureTz: string };
  window: { opensAtUtc: string; closesAtUtc: string; closesInMinutes: number };
  prefs: Prefs;
  hasPassportOnFile: boolean;
  nextStep: string;
}

export interface ManualBookingInput {
  airline: string;
  pnr: string;
  lastName: string;
  firstName?: string;
  flightNo: string;
  from: string;
  to: string;
  /** "2027-06-12T07:05" (local time at the origin airport). */
  departureLocal: string;
  departureTz?: string;
  hasPaidSeat?: boolean;
}

export interface AddResult {
  booking: BookingRecord;
  created: boolean;
  newJobs: JobView[];
  warnings: string[];
}

export interface DueReminder {
  jobId: string;
  kind: string;
  title: string;
  message: string;
}

const normPnr = (s: string) => s.trim().toUpperCase();

function normalizeFlightNo(raw: string): { flightNo: string; airline?: AirlineCode } {
  const m = /^([A-Z0-9]{2,3}?)\s*(\d{1,4}[A-Z]?)$/i.exec(raw.trim().replace(/\s+/g, " "));
  if (!m) throw new UserError(`Flight number "${raw}" should look like "U2 1418"`);
  const alias = CARRIER_ALIASES[m[1]!.toUpperCase()];
  return { flightNo: `${alias?.iata ?? m[1]!.toUpperCase()} ${m[2]!.toUpperCase()}`, airline: alias?.airline };
}

export function resolveAirline(input: string): AirlineCode {
  const s = input.trim();
  if (isSupportedAirline(s.toUpperCase())) return s.toUpperCase() as AirlineCode;
  const alias = CARRIER_ALIASES[s.toUpperCase()];
  if (alias) return alias.airline;
  const byName = Object.values(AIRLINE_RULES).find((r) => r.name.toLowerCase().replace(/\s+/g, "") === s.toLowerCase().replace(/\s+/g, ""));
  if (byName) return byName.code;
  throw new UserError(`Unknown airline "${input}". Supported: ${Object.values(AIRLINE_RULES).map((r) => `${r.code} (${r.name})`).join(", ")}`);
}

/** "TESTPERSON/ALEX MR" -> "Alex Testperson". */
export function displayNameFromBcbp(name: string): string {
  const [last = "", first = ""] = name.trim().split("/");
  const given = first.replace(/\s+(MR|MRS|MS|MISS|MSTR|DR|CHD|INF)$/i, "");
  const cap = (s: string) => s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());
  return [cap(given), cap(last)].filter(Boolean).join(" ");
}

/**
 * Everything Checkin Pilot can do, independent of the interface. The CLI and
 * the MCP server are thin wrappers around this class.
 */
export class CheckinPilot {
  readonly home: string;
  readonly store: Store;
  readonly now: () => Date;

  constructor(readonly opts: { home?: string; env?: NodeJS.ProcessEnv; now?: () => Date } = {}) {
    const env = opts.env ?? process.env;
    this.home = opts.home ?? resolveHome(env);
    this.store = new Store(this.home);
    this.now = opts.now ?? resolveNow(env);
  }

  private get env() {
    return this.opts.env ?? process.env;
  }

  // ---------- bookings ----------

  async addBookingFromEmail(raw: string | Buffer, opts: { hasPaidSeat?: boolean } = {}): Promise<AddResult> {
    const parsed = await parseBookingEmail(raw);
    if (!parsed.ok) {
      const got = parsed.partial;
      throw new UserError(
        `Could not read the booking from this e-mail. Missing: ${parsed.missing.join(", ")}.` +
          (got.pnr ? ` Found booking reference ${got.pnr}.` : "") +
          ` Add it by hand instead: checkin-pilot add --airline <code> --pnr <ref> --last-name <name> --flight "<XX 1234>" --from <IATA> --to <IATA> --date <YYYY-MM-DDTHH:mm>`,
      );
    }
    return this.upsertBooking(parsed.booking, "email", parsed.warnings, opts.hasPaidSeat ?? false);
  }

  async addBooking(input: ManualBookingInput): Promise<AddResult> {
    const { flightNo, airline: fromFlight } = normalizeFlightNo(input.flightNo);
    const airline = input.airline ? resolveAirline(input.airline) : fromFlight;
    if (!airline) throw new UserError("Missing airline");
    const from = input.from.trim().toUpperCase();
    const to = input.to.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new UserError("--from and --to must be 3-letter IATA airport codes");
    const departureTz = input.departureTz ?? airportTz(from);
    if (!departureTz) throw new UserError(`Unknown time zone for airport ${from}; pass it explicitly (e.g. --tz Europe/Zurich)`);
    const pnr = normPnr(input.pnr);
    if (!/^[A-Z0-9]{5,8}$/.test(pnr)) throw new UserError(`Booking reference "${input.pnr}" should be 5-8 letters/digits`);
    const flight: Flight = { flightNo, from, to, departureLocal: input.departureLocal.trim().replace(" ", "T").slice(0, 16), departureTz };
    try {
      departureUtc(flight);
    } catch (e) {
      throw new UserError((e as Error).message);
    }
    const lastName = input.lastName.trim();
    const booking: Booking = {
      airline,
      pnr,
      lastName,
      passengers: [{ firstName: input.firstName?.trim() ?? "", lastName }],
      flights: [flight],
    };
    return this.upsertBooking(booking, "manual", [], input.hasPaidSeat ?? false);
  }

  /** Adds a booking, or merges new flights/passengers into an existing one with the same airline + PNR. */
  private upsertBooking(booking: Booking, source: BookingRecord["source"], warnings: string[], hasPaidSeat: boolean): AddResult {
    const nowIso = this.now().toISOString();
    return this.store.update((data) => {
      let rec = data.bookings.find((b) => b.booking.airline === booking.airline && b.booking.pnr === booking.pnr);
      const created = !rec;
      if (!rec) {
        let id = booking.pnr.toLowerCase();
        if (data.bookings.some((b) => b.id === id)) id = `${id}-${booking.airline.toLowerCase()}`;
        rec = { id, createdAt: nowIso, updatedAt: nowIso, source, booking: { ...booking, flights: [] }, hasPaidSeat, warnings };
        data.bookings.push(rec);
      } else {
        rec.updatedAt = nowIso;
        rec.hasPaidSeat ||= hasPaidSeat;
        rec.warnings = [...new Set([...rec.warnings, ...warnings])];
      }
      for (const p of booking.passengers) {
        const known = rec.booking.passengers.find((q) => q.lastName.toLowerCase() === p.lastName.toLowerCase() && (q.firstName || "").toLowerCase() === (p.firstName || "").toLowerCase());
        if (!known) rec.booking.passengers.push(p);
      }
      // Flights are only appended, never re-sorted, so job ids stay stable.
      for (const f of booking.flights) {
        if (!rec.booking.flights.some((g) => g.flightNo === f.flightNo && g.departureLocal === f.departureLocal)) rec.booking.flights.push(f);
      }
      const newJobs = this.syncJobs(data, rec);
      return { booking: structuredClone(rec), created, newJobs: newJobs.map((j) => this.view(j, data)), warnings };
    });
  }

  private syncJobs(data: StoreData, rec: BookingRecord): JobRecord[] {
    const rule = getAirlineRule(rec.booking.airline);
    const created: JobRecord[] = [];
    rec.booking.flights.forEach((flight, flightIndex) => {
      if (data.jobs.some((j) => j.bookingId === rec.id && j.flightIndex === flightIndex)) return;
      const s = computeCheckinSchedule(flight, rule, { hasPaidSeat: rec.hasPaidSeat });
      const job: JobRecord = {
        id: `${rec.id}-${flightIndex + 1}`,
        bookingId: rec.id,
        flightIndex,
        flightNo: flight.flightNo,
        from: flight.from,
        to: flight.to,
        departureLocal: flight.departureLocal,
        departureTz: flight.departureTz,
        departureUtc: s.departureUtc,
        opensAtUtc: s.opensAtUtc,
        closesAtUtc: s.closesAtUtc,
        mode: rule.nativeAutoCheckIn === "free" ? "native" : "agent",
        status: "pending",
        updatedAt: this.now().toISOString(),
        boardingPasses: [],
        walletFiles: [],
        remindersSent: [],
      };
      data.jobs.push(job);
      created.push(job);
    });
    return created;
  }

  removeBooking(bookingId: string): { removedJobs: number; removedFiles: number } {
    return this.store.update((data) => {
      const rec = this.findBooking(data, bookingId);
      const jobs = data.jobs.filter((j) => j.bookingId === rec.id);
      let removedFiles = 0;
      for (const j of jobs) for (const f of j.walletFiles) (rmSync(f, { force: true }), removedFiles++);
      data.jobs = data.jobs.filter((j) => j.bookingId !== rec.id);
      data.bookings = data.bookings.filter((b) => b.id !== rec.id);
      return { removedJobs: jobs.length, removedFiles };
    });
  }

  private findBooking(data: StoreData, idOrPnr: string): BookingRecord {
    const key = idOrPnr.trim().toLowerCase();
    const rec = data.bookings.find((b) => b.id === key) ?? data.bookings.find((b) => b.booking.pnr.toLowerCase() === key);
    if (!rec) throw new UserError(`No booking "${idOrPnr}". Run "checkin-pilot list" to see bookings.`);
    return rec;
  }

  private findJob(data: StoreData, jobId: string): JobRecord {
    const job = data.jobs.find((j) => j.id === jobId.trim().toLowerCase());
    if (!job) throw new UserError(`No check-in job "${jobId}". Run "checkin-pilot list" to see job ids.`);
    return job;
  }

  // ---------- sensitive data ----------

  setSensitive(bookingId: string, values: SensitiveData): void {
    const clean = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== "")) as SensitiveData;
    if (Object.keys(clean).length === 0) return;
    this.store.ensureHome();
    const key = loadKey(this.home, this.env, { create: true })!;
    this.store.update((data) => {
      const rec = this.findBooking(data, bookingId);
      const previous = rec.sensitive ? decryptJson<SensitiveData>(rec.sensitive, key, rec.id) : {};
      rec.sensitive = encryptJson({ ...previous, ...clean }, key, rec.id);
    });
  }

  /** Decrypts passport data. CLI only (`show --reveal`); the MCP server never calls this. */
  revealSensitive(bookingId: string): SensitiveData | undefined {
    const data = this.store.read();
    const rec = this.findBooking(data, bookingId);
    if (!rec.sensitive) return undefined;
    const key = loadKey(this.home, this.env, { create: false });
    if (!key) throw new UserError("Encrypted data is present but no key was found (set CHECKIN_PILOT_KEY or restore the key file)");
    return decryptJson<SensitiveData>(rec.sensitive, key, rec.id);
  }

  // ---------- views ----------

  private windowState(job: JobRecord, now = this.now()): WindowState {
    const t = now.getTime();
    return t < Date.parse(job.opensAtUtc) ? "notYetOpen" : t < Date.parse(job.closesAtUtc) ? "open" : "closed";
  }

  private view(job: JobRecord, data: StoreData): JobView {
    const rec = data.bookings.find((b) => b.id === job.bookingId)!;
    const window = this.windowState(job);
    let state: JobState;
    if (job.status === "checkedIn") state = "checkedIn";
    else if (job.status === "cancelled") state = "cancelled";
    else if (job.mode === "native") state = "native";
    else if (window === "closed") state = "missed";
    else if (job.status === "needsUser") state = "needsUser";
    else state = window === "open" ? "due" : "scheduled";
    return {
      ...structuredClone(job),
      airline: rec.booking.airline,
      airlineName: getAirlineRule(rec.booking.airline).name,
      pnr: rec.booking.pnr,
      window,
      state,
      playbook: playbookIdFor(rec.booking.airline),
    };
  }

  listBookings(): { bookings: Array<Omit<BookingRecord, "sensitive"> & { hasPassportOnFile: boolean; jobs: JobView[] }>; prefs: Prefs } {
    const data = this.store.read();
    const bookings = data.bookings.map(({ sensitive, ...b }) => ({
      ...structuredClone(b),
      hasPassportOnFile: !!sensitive,
      jobs: data.jobs.filter((j) => j.bookingId === b.id).map((j) => this.view(j, data)),
    }));
    return { bookings, prefs: data.prefs };
  }

  /** Check-ins whose online window is open now and that an agent should do. */
  dueCheckins(opts: { includeNative?: boolean } = {}): DueCheckin[] {
    const data = this.store.read();
    const now = this.now();
    return data.jobs
      .filter((j) => j.status === "pending" && this.windowState(j, now) === "open" && (opts.includeNative || j.mode === "agent"))
      .sort((a, b) => a.closesAtUtc.localeCompare(b.closesAtUtc))
      .map((j) => {
        const rec = data.bookings.find((b) => b.id === j.bookingId)!;
        const rule = getAirlineRule(rec.booking.airline);
        const playbook = playbookIdFor(rec.booking.airline);
        return {
          jobId: j.id,
          mode: j.mode,
          airline: { code: rule.code, name: rule.name },
          playbook,
          checkInUrl: rule.checkInUrl,
          booking: { pnr: rec.booking.pnr, lastName: rec.booking.lastName, passengers: structuredClone(rec.booking.passengers) },
          flight: { flightNo: j.flightNo, from: j.from, to: j.to, departureLocal: j.departureLocal, departureTz: j.departureTz },
          window: {
            opensAtUtc: j.opensAtUtc,
            closesAtUtc: j.closesAtUtc,
            closesInMinutes: Math.floor((Date.parse(j.closesAtUtc) - now.getTime()) / 60_000),
          },
          prefs: data.prefs,
          hasPassportOnFile: !!rec.sensitive,
          nextStep:
            j.mode === "native"
              ? `${rule.name} checks you in for free. Make sure its automatic check-in is switched on; see playbook ${playbook}.`
              : `Read playbook "${playbook}", check in on the airline's site with the user's own login, then record the boarding pass with job id ${j.id}.`,
        };
      });
  }

  getPlaybook(airline: string): Playbook {
    return loadPlaybook(airline, this.home, this.env);
  }

  getPrefs(): Prefs {
    return this.store.read().prefs;
  }

  setPrefs(p: Partial<Pick<Prefs, "seat" | "zone">>): Prefs {
    if (p.seat && !["window", "aisle", "any"].includes(p.seat)) throw new UserError("seat must be window, aisle or any");
    if (p.zone && !["front", "any"].includes(p.zone)) throw new UserError("zone must be front or any");
    return this.store.update((data) => {
      data.prefs = { ...data.prefs, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)), allowPaidExtras: false };
      return data.prefs;
    });
  }

  // ---------- after check-in ----------

  /**
   * Stores the boarding pass(es) for a job from a PDF, an image or a BCBP
   * string, and marks the job checked in. The barcode text is kept byte for
   * byte; it is checked against the booking (route must match, PNR/flight/date
   * mismatches are warnings).
   */
  async recordBoardingPass(jobId: string, input: { path?: string; bytes?: Uint8Array; text?: string }): Promise<{ job: JobView; added: BoardingPassRecord[]; warnings: string[] }> {
    const snapshot = this.store.read();
    const job0 = this.findJob(snapshot, jobId);
    const scan = await scanBoardingPass(input);
    const rec0 = snapshot.bookings.find((b) => b.id === job0.bookingId)!;
    const added: BoardingPassRecord[] = [];
    const allWarnings: string[] = [];
    const errors: string[] = [];
    scan.bcbp.forEach((bcbp, i) => {
      const decoded = decodeBcbp(bcbp);
      const leg = decoded.legs.find((l) => l.from === job0.from && l.to === job0.to);
      if (!leg) {
        errors.push(`Boarding pass ${decoded.legs.map((l) => `${l.from}-${l.to}`).join(", ")} does not match flight ${job0.flightNo} ${job0.from}-${job0.to}`);
        return;
      }
      const warnings = checkLeg(leg, job0, rec0.booking.pnr);
      allWarnings.push(...warnings);
      added.push({
        bcbp,
        source: scan.source,
        barcodeFormat: scan.formats[i],
        passengerName: decoded.passengerName,
        seat: leg.seat,
        recordedAt: this.now().toISOString(),
        warnings,
      });
    });
    if (added.length === 0) throw new UserError(errors.join("; "));
    allWarnings.push(...errors);
    const job = this.store.update((data) => {
      const job = this.findJob(data, jobId);
      for (const bp of added) {
        const existing = job.boardingPasses.findIndex((b) => b.bcbp === bp.bcbp);
        if (existing >= 0) job.boardingPasses[existing] = bp;
        else job.boardingPasses.push(bp);
      }
      job.status = "checkedIn";
      delete job.problem;
      job.updatedAt = this.now().toISOString();
      return this.view(job, data);
    });
    return { job, added, warnings: allWarnings };
  }

  /** The agent could not finish (captcha, 2FA, passport prompt, paid-only seats...). */
  reportProblem(jobId: string, reason: string): JobView {
    return this.store.update((data) => {
      const job = this.findJob(data, jobId);
      if (job.status !== "checkedIn") job.status = "needsUser";
      job.problem = { reason: reason.trim() || "unspecified", at: this.now().toISOString() };
      job.updatedAt = this.now().toISOString();
      return this.view(job, data);
    });
  }

  markAgentLaunched(jobIds: string[]) {
    this.store.update((data) => {
      for (const j of data.jobs) if (jobIds.includes(j.id)) j.agentLaunchedAt = this.now().toISOString();
    });
  }

  /**
   * Writes one .pkpass per boarding pass. Signed when Apple Pass Type ID
   * certificates are configured (see app/README.md), otherwise unsigned:
   * a valid bundle that Apple Wallet will NOT open until it is signed.
   */
  createWalletPass(jobId: string, opts: { outDir?: string } = {}): { files: string[]; signed: boolean; warning?: string } {
    const data = this.store.read();
    const job = this.findJob(data, jobId);
    if (job.boardingPasses.length === 0) throw new UserError(`No boarding pass recorded for ${job.id} yet. Run: checkin-pilot done ${job.id} --pass <pdf|png|bcbp>`);
    const rec = data.bookings.find((b) => b.id === job.bookingId)!;
    const rule = getAirlineRule(rec.booking.airline);
    const config = loadWalletConfig(this.env);
    const outDir = opts.outDir ?? passesDir(this.home);
    mkdirSync(outDir, { recursive: true, mode: 0o700 });
    const files = job.boardingPasses.map((bp, i) => {
      const passJson = buildBoardingPassJson(
        {
          bcbp: bp.bcbp,
          passengerDisplayName: displayNameFromBcbp(bp.passengerName),
          flightNo: job.flightNo,
          airlineName: rule.name,
          from: job.from,
          to: job.to,
          departureLocal: job.departureLocal,
          departureTz: job.departureTz,
          seat: bp.seat || undefined,
          serialNumber: `${job.id}-${i + 1}`,
        },
        config,
      );
      const buffer = config.certificates ? generatePkpass(passJson, config).buffer : buildUnsignedPkpass(passJson);
      const slug = bp.passengerName.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
      const file = join(outDir, `${job.id}-${slug || i + 1}.pkpass`);
      writeFileSync(file, buffer, { mode: 0o600 });
      return file;
    });
    this.store.update((d) => {
      const j = this.findJob(d, jobId);
      j.walletFiles = [...new Set([...j.walletFiles, ...files])];
    });
    const signed = !!config.certificates;
    return {
      files,
      signed,
      warning: signed
        ? undefined
        : "UNSIGNED pass: Apple Wallet will not open it until it is signed with an Apple Pass Type ID certificate (see README > Apple Wallet). Keep the airline's own boarding pass as your primary document.",
    };
  }

  // ---------- reminders ----------

  /**
   * Reminders that are due now and not sent yet (at most one per job: the most
   * recent kind). Marks them as sent so a cron tick does not repeat them.
   */
  dueReminders(): DueReminder[] {
    const now = this.now();
    return this.store.update((data) => {
      const out: DueReminder[] = [];
      for (const job of data.jobs) {
        if (job.status === "checkedIn" || job.status === "cancelled") continue;
        if (this.windowState(job, now) !== "open") continue;
        const rec = data.bookings.find((b) => b.id === job.bookingId)!;
        const rule = getAirlineRule(rec.booking.airline);
        const flight = rec.booking.flights[job.flightIndex]!;
        const s = computeCheckinSchedule(flight, rule, { hasPaidSeat: rec.hasPaidSeat });
        const kinds = job.mode === "native" ? s.reminders.filter((r) => r.kind === "open") : s.reminders;
        const fresh = kinds.filter((r) => Date.parse(r.atUtc) <= now.getTime() && !job.remindersSent.includes(r.kind));
        if (fresh.length === 0) continue;
        job.remindersSent.push(...fresh.map((r) => r.kind));
        const latest = fresh[fresh.length - 1]!;
        const route = `${job.flightNo} ${job.from}-${job.to}`;
        const closes = DateTime.fromISO(job.closesAtUtc).setZone(job.departureTz).toFormat("ccc d LLL HH:mm");
        const title =
          job.mode === "native"
            ? `${rule.name} auto check-in: ${route}`
            : latest.kind === "finalCall"
              ? `FINAL CALL: check in for ${route}`
              : latest.kind === "lastCall"
                ? `Last call: check in for ${route}`
                : `Check-in is open: ${route}`;
        const message =
          job.mode === "native"
            ? `${rule.name} checks you in automatically for free. Make sure it is switched on for booking ${rec.booking.pnr}.`
            : `Online check-in closes ${closes} (local time). Let your agent run checkin-pilot, or check in yourself: ${rule.checkInUrl}` +
              (latest.kind === "finalCall" ? ` Airport check-in: ${rule.airportFeeNote}.` : "") +
              (job.problem ? ` The agent stopped earlier: ${job.problem.reason}.` : "");
        out.push({ jobId: job.id, kind: latest.kind, title, message });
      }
      return out;
    });
  }
}

function checkLeg(leg: BcbpLeg, job: JobRecord, pnr: string): string[] {
  const warnings: string[] = [];
  if (leg.pnr && leg.pnr !== pnr) warnings.push(`Booking reference on the pass (${leg.pnr}) differs from the booking (${pnr})`);
  const [, number = ""] = job.flightNo.split(" ");
  if (leg.flightNumber.replace(/^0+/, "") !== number.replace(/^0+/, "")) warnings.push(`Flight number on the pass (${leg.carrier} ${leg.flightNumber}) differs from ${job.flightNo}`);
  if (leg.julianDate !== dayOfYear(job.departureLocal)) warnings.push(`Date on the pass (day ${leg.julianDate}) differs from the flight date ${job.departureLocal.slice(0, 10)}`);
  return warnings;
}
