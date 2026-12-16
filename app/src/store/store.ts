import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { Booking } from "../domain/types";
import type { EncryptedBlob } from "./crypto";
import { lockFile, storeFile } from "./paths";

export type SeatPreference = "window" | "aisle" | "any";
export type SeatZone = "front" | "any";

export interface Prefs {
  /** Preferred seat type, used only when the airline offers it for free. */
  seat: SeatPreference;
  /** Prefer rows near the front, again only among free seats. */
  zone: SeatZone;
  /** Never buy anything during check-in. Fixed to false; kept explicit for agents. */
  allowPaidExtras: false;
}

export const DEFAULT_PREFS: Prefs = { seat: "any", zone: "any", allowPaidExtras: false };

/** Passport/ID data. Optional, encrypted at rest, never returned over MCP. */
export interface SensitiveData {
  passportNumber?: string;
  nationality?: string;
  passportExpiry?: string;
  dateOfBirth?: string;
  issuingCountry?: string;
}

export interface BookingRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  source: "email" | "manual";
  booking: Booking;
  /** The user bought a seat (Ryanair/Wizz/Vueling open earlier then). */
  hasPaidSeat: boolean;
  warnings: string[];
  sensitive?: EncryptedBlob;
}

export type JobStatus = "pending" | "checkedIn" | "needsUser" | "cancelled";
/** agent: a browser agent checks in. native: the airline does it for free (SWISS, Lufthansa). */
export type JobMode = "agent" | "native";

export interface BoardingPassRecord {
  bcbp: string;
  source: "image" | "pdf" | "text";
  barcodeFormat?: string;
  passengerName: string;
  seat: string;
  recordedAt: string;
  warnings: string[];
}

export interface JobRecord {
  id: string;
  bookingId: string;
  flightIndex: number;
  flightNo: string;
  from: string;
  to: string;
  departureLocal: string;
  departureTz: string;
  departureUtc: string;
  opensAtUtc: string;
  closesAtUtc: string;
  mode: JobMode;
  status: JobStatus;
  updatedAt: string;
  boardingPasses: BoardingPassRecord[];
  walletFiles: string[];
  remindersSent: string[];
  problem?: { reason: string; at: string };
  agentLaunchedAt?: string;
}

export interface StoreData {
  version: 1;
  prefs: Prefs;
  bookings: BookingRecord[];
  jobs: JobRecord[];
}

const empty = (): StoreData => ({ version: 1, prefs: { ...DEFAULT_PREFS }, bookings: [], jobs: [] });

/**
 * A single JSON file (<home>/store.json, mode 0600, directory 0700).
 * Writes are atomic (temp file + rename) and serialised with a lock file, so
 * the CLI, a cron tick and the MCP server can run at the same time.
 */
export class Store {
  constructor(readonly home: string) {}

  read(): StoreData {
    const path = storeFile(this.home);
    if (!existsSync(path)) return empty();
    const data = JSON.parse(readFileSync(path, "utf8")) as StoreData;
    if (data.version !== 1) throw new Error(`Unsupported store version ${String(data.version)} in ${path}`);
    return { ...empty(), ...data, prefs: { ...DEFAULT_PREFS, ...data.prefs, allowPaidExtras: false } };
  }

  /** Read-modify-write under the lock. Returns whatever `fn` returns. */
  update<T>(fn: (data: StoreData) => T): T {
    this.ensureHome();
    const release = this.lock();
    try {
      const data = this.read();
      const result = fn(data);
      this.write(data);
      return result;
    } finally {
      release();
    }
  }

  ensureHome() {
    mkdirSync(this.home, { recursive: true, mode: 0o700 });
  }

  private write(data: StoreData) {
    const path = storeFile(this.home);
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
    renameSync(tmp, path);
  }

  private lock(): () => void {
    const path = lockFile(this.home);
    const deadline = Date.now() + 10_000;
    for (;;) {
      try {
        const fd = openSync(path, "wx", 0o600);
        closeSync(fd);
        return () => rmSync(path, { force: true });
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
        // A lock older than 30s belongs to a crashed process.
        try {
          if (Date.now() - statSync(path).mtimeMs > 30_000) rmSync(path, { force: true });
        } catch {
          /* removed meanwhile */
        }
        if (Date.now() > deadline) throw new Error(`Store is locked (${path}); remove it if no other checkin-pilot is running`);
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
      }
    }
  }
}
