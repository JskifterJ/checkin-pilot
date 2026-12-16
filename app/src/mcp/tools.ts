import { z } from "zod";
import type { CheckinPilot } from "../core/service";
import { looksLikeBcbp } from "../barcode/decode";

/**
 * MCP tools. Handlers are plain functions over CheckinPilot so they can be
 * tested without a transport. Passport data is never returned by any tool.
 */

export interface ToolResult {
  [key: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: z.ZodRawShape;
  annotations: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
  handler: (pilot: CheckinPilot, args: Record<string, unknown>) => Promise<unknown> | unknown;
}

const text = (v: unknown): ToolResult => ({ content: [{ type: "text", text: typeof v === "string" ? v : JSON.stringify(v, null, 2) }] });

export const TOOLS: ToolDef[] = [
  {
    name: "add_booking_from_email",
    title: "Add booking from e-mail",
    description:
      "Parse a flight booking confirmation e-mail (raw .eml/MIME, HTML or plain text) and store the booking locally, creating one check-in job per flight. " +
      "Give either email_text or file_path. Re-adding the same booking is safe (new flights are merged). Returns the booking and the new job ids with their check-in opening times.",
    inputSchema: {
      email_text: z.string().optional().describe("The full e-mail, raw MIME or pasted text"),
      file_path: z.string().optional().describe("Path to a .eml or .txt file on this machine"),
      has_paid_seat: z.boolean().optional().describe("True if the traveller bought a seat (check-in opens earlier on Ryanair, Wizz Air, Vueling)"),
    },
    annotations: { idempotentHint: true, openWorldHint: false },
    handler: async (pilot, a) => {
      let raw: string | Buffer;
      if (typeof a.email_text === "string" && a.email_text.trim()) raw = a.email_text;
      else if (typeof a.file_path === "string") raw = (await import("node:fs")).readFileSync(a.file_path);
      else throw new Error("Give email_text or file_path");
      const r = await pilot.addBookingFromEmail(raw, { hasPaidSeat: a.has_paid_seat === true });
      return summarizeAdd(r);
    },
  },
  {
    name: "add_booking",
    title: "Add booking by hand",
    description:
      "Store one flight of a booking from explicit fields. Call once per flight; the same airline + booking reference merges into one booking. " +
      "Airline: IATA code or name (U2 easyJet, W6 Wizz Air, FR Ryanair, VY Vueling, LX SWISS, LH Lufthansa, WK Edelweiss).",
    inputSchema: {
      airline: z.string().describe("Airline code or name, e.g. U2 or easyJet"),
      pnr: z.string().describe("Booking reference, e.g. K7Q2ZX"),
      last_name: z.string().describe("Lead passenger surname as on the booking"),
      first_name: z.string().optional(),
      flight_number: z.string().describe('Flight number, e.g. "U2 1234"'),
      from: z.string().describe("Origin IATA airport code"),
      to: z.string().describe("Destination IATA airport code"),
      departure_local: z.string().describe("Local departure time at the origin, YYYY-MM-DDTHH:mm"),
      departure_tz: z.string().optional().describe("IANA zone of the origin airport; only needed if the airport is unknown"),
      has_paid_seat: z.boolean().optional(),
    },
    annotations: { idempotentHint: true, openWorldHint: false },
    handler: async (pilot, a) =>
      summarizeAdd(
        await pilot.addBooking({
          airline: String(a.airline),
          pnr: String(a.pnr),
          lastName: String(a.last_name),
          firstName: a.first_name as string | undefined,
          flightNo: String(a.flight_number),
          from: String(a.from),
          to: String(a.to),
          departureLocal: String(a.departure_local),
          departureTz: a.departure_tz as string | undefined,
          hasPaidSeat: a.has_paid_seat === true,
        }),
      ),
  },
  {
    name: "list_bookings",
    title: "List bookings",
    description:
      "List all stored bookings with their check-in jobs. Each job has an id (use it in other tools), a state " +
      "(scheduled, due, checkedIn, needsUser, missed, native) and the UTC times when online check-in opens and closes. Also returns the user's seat preferences.",
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: (pilot) => {
      const { bookings, prefs } = pilot.listBookings();
      return {
        prefs,
        bookings: bookings.map((b) => ({
          id: b.id,
          airline: b.booking.airline,
          pnr: b.booking.pnr,
          passengers: b.booking.passengers,
          hasPassportOnFile: b.hasPassportOnFile,
          jobs: b.jobs.map((j) => ({
            jobId: j.id,
            flightNo: j.flightNo,
            from: j.from,
            to: j.to,
            departureLocal: j.departureLocal,
            departureTz: j.departureTz,
            opensAtUtc: j.opensAtUtc,
            closesAtUtc: j.closesAtUtc,
            state: j.state,
            playbook: j.playbook,
            boardingPasses: j.boardingPasses.length,
            walletFiles: j.walletFiles,
            problem: j.problem,
          })),
        })),
      };
    },
  },
  {
    name: "get_due_checkins",
    title: "Get due check-ins",
    description:
      "Check-ins whose online check-in window is open right now and still need doing. Start here. For each item: read the airline playbook " +
      "(get_airline_playbook), check in on the airline's own website with the user's own login and booking, choosing only free seats that match prefs " +
      "and declining every paid extra, download the boarding pass, then call record_boarding_pass. If a captcha, 2FA code, passport/ID form or payment " +
      "appears, stop, call report_checkin_problem and tell the user. Empty list = nothing to do.",
    inputSchema: {
      include_native: z.boolean().optional().describe("Also list SWISS/Lufthansa flights the airline checks in itself"),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: (pilot, a) => pilot.dueCheckins({ includeNative: a.include_native === true }),
  },
  {
    name: "get_airline_playbook",
    title: "Get airline playbook",
    description:
      "Step-by-step instructions (markdown) for checking in on one airline's website: where to go, which fields, seat selection, how to get the boarding pass, " +
      "when to stop and hand over to the user, and known pitfalls. Read it fully before checking in. Accepts a code or name (U2, easyjet, W6, ryanair, VY, LX, ...).",
    inputSchema: { airline: z.string().describe("Airline code or name, or the playbook id from get_due_checkins") },
    annotations: { readOnlyHint: true, openWorldHint: false },
    handler: (pilot, a) => pilot.getPlaybook(String(a.airline)).markdown,
  },
  {
    name: "record_boarding_pass",
    title: "Record boarding pass",
    description:
      "After a successful check-in, store the boarding pass for a job and mark it checked in. Give ONE of: file_path (the downloaded PDF, or a PNG/JPEG " +
      "screenshot of the barcode), image_base64 (PNG/JPEG/PDF bytes), or bcbp (the barcode text). The barcode (PDF417/Aztec/QR) is decoded locally and " +
      "kept byte for byte. Call once per passenger file, or pass a PDF that holds all passengers. Returns warnings if the pass does not match the booking.",
    inputSchema: {
      job_id: z.string().describe("Job id from get_due_checkins, e.g. k7q2zx-1"),
      file_path: z.string().optional(),
      image_base64: z.string().optional(),
      bcbp: z.string().optional(),
    },
    annotations: { idempotentHint: true, openWorldHint: false },
    handler: async (pilot, a) => {
      const jobId = String(a.job_id);
      let input: { path?: string; bytes?: Uint8Array; text?: string };
      if (typeof a.bcbp === "string" && a.bcbp) input = { text: a.bcbp };
      else if (typeof a.file_path === "string" && a.file_path) input = { path: a.file_path };
      else if (typeof a.image_base64 === "string" && a.image_base64) input = { bytes: Buffer.from(a.image_base64.replace(/^data:[^,]+,/, ""), "base64") };
      else throw new Error("Give file_path, image_base64 or bcbp");
      if (input.text && !looksLikeBcbp(input.text)) throw new Error("bcbp must be the IATA barcode text starting with M1");
      const r = await pilot.recordBoardingPass(jobId, input);
      return {
        jobId: r.job.id,
        state: r.job.state,
        recorded: r.added.map((b) => ({ passenger: b.passengerName, seat: b.seat, format: b.barcodeFormat ?? b.source })),
        warnings: r.warnings,
        next: `Call create_wallet_pass with job_id ${r.job.id}`,
      };
    },
  },
  {
    name: "create_wallet_pass",
    title: "Create Wallet pass",
    description:
      "Write an Apple Wallet .pkpass file for each boarding pass recorded on a job and return the file paths. Signed if the user configured an Apple " +
      "Pass Type ID certificate; otherwise UNSIGNED (Wallet will not open it) and a warning says so: relay that warning to the user.",
    inputSchema: {
      job_id: z.string(),
      out_dir: z.string().optional().describe("Directory for the .pkpass files (default ~/.checkin-pilot/passes)"),
    },
    annotations: { idempotentHint: true, openWorldHint: false },
    handler: (pilot, a) => pilot.createWalletPass(String(a.job_id), { outDir: a.out_dir as string | undefined }),
  },
  {
    name: "report_checkin_problem",
    title: "Report check-in problem",
    description:
      "Mark a job as needing the user when you cannot finish: captcha, 2FA/verification code, passport or ID form, identity verification, " +
      "only paid seats offered without a free option, site error, or anything unexpected. Never try to solve or bypass a captcha. " +
      "The user then gets reminders until the window closes.",
    inputSchema: {
      job_id: z.string(),
      reason: z.string().describe("Short reason, e.g. 'captcha on login page'"),
    },
    annotations: { idempotentHint: true, openWorldHint: false },
    handler: (pilot, a) => {
      const j = pilot.reportProblem(String(a.job_id), String(a.reason));
      return { jobId: j.id, state: j.state, closesAtUtc: j.closesAtUtc, tellUser: `Check-in for ${j.flightNo} needs you: ${j.problem?.reason}` };
    },
  },
];

function summarizeAdd(r: Awaited<ReturnType<CheckinPilot["addBooking"]>>) {
  return {
    bookingId: r.booking.id,
    created: r.created,
    airline: r.booking.booking.airline,
    pnr: r.booking.booking.pnr,
    passengers: r.booking.booking.passengers,
    newJobs: r.newJobs.map((j) => ({ jobId: j.id, flightNo: j.flightNo, from: j.from, to: j.to, departureLocal: j.departureLocal, opensAtUtc: j.opensAtUtc, closesAtUtc: j.closesAtUtc, state: j.state })),
    warnings: r.warnings,
  };
}

/** Runs a tool by name, converting results and errors to MCP content. */
export async function callTool(pilot: CheckinPilot, name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { ...text(`Unknown tool ${name}`), isError: true };
  try {
    return text(await tool.handler(pilot, args));
  } catch (e) {
    return { ...text(`Error: ${(e as Error).message}`), isError: true };
  }
}
