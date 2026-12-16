import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Command, CommanderError, Option } from "commander";
import { CheckinPilot, UserError, displayNameFromBcbp, type JobView } from "../core/service";
import { listPlaybooks } from "../core/playbooks";
import { looksLikeBcbp } from "../barcode/decode";
import { decodeBcbp } from "../wallet/bcbp";
import { colorsFor, jobLine, localTime, relative, type Colors } from "./format";
import { defaultKind, planSchedule, type ScheduleKind } from "./schedule";

export interface CliIO {
  env: NodeJS.ProcessEnv;
  stdout: (s: string) => void;
  stderr: (s: string) => void;
  readStdin?: () => Promise<string>;
  isTTY?: boolean;
  /** argv used to run this CLI again from cron/systemd (defaults to node + this script). */
  selfCommand?: string[];
  /** Runs a shell command (tick --agent, schedule install --yes). Injected in tests. */
  run?: (cmd: string, args: string[], opts?: { input?: string; shell?: boolean }) => { status: number | null; stdout: string };
}

export const VERSION = "0.1.0";
export const DEFAULT_AGENT_CMD =
  'claude -p "Use the checkin-pilot skill: check in for every due check-in (checkin-pilot due), record the boarding passes, create the Wallet passes and tell me what happened."';

const defaultRun: NonNullable<CliIO["run"]> = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { input: opts.input, shell: opts.shell, encoding: "utf8", stdio: opts.input !== undefined ? ["pipe", "pipe", "inherit"] : ["ignore", "pipe", "inherit"] });
  return { status: r.status, stdout: r.stdout ?? "" };
};

function selfCommand(io: CliIO): string[] {
  if (io.selfCommand) return io.selfCommand;
  const script = process.argv[1];
  if (script && existsSync(script)) return [process.execPath, realpathSync(script)];
  return ["checkin-pilot"];
}

export async function runCli(argv: string[], io: CliIO): Promise<number> {
  const c = colorsFor(io.env, io.isTTY ?? false);
  const pilot = new CheckinPilot({ env: io.env });
  const out = (s = "") => io.stdout(s + "\n");
  const err = (s: string) => io.stderr(s + "\n");
  const json = (v: unknown) => out(JSON.stringify(v, null, 2));
  const ok = (s: string) => out(`${c.green("✓")} ${s}`);
  const warn = (s: string) => out(`${c.yellow("!")} ${c.yellow(s)}`);

  const program = new Command()
    .name("checkin-pilot")
    .description("Your own agent checks you in the second check-in opens and puts the boarding pass in your Wallet.\nRuns on your machine; your booking and passport data stay in " + pilot.home)
    .version(VERSION)
    .option("--json", "machine-readable output (for agents and scripts)")
    .exitOverride()
    .configureOutput({ writeOut: io.stdout, writeErr: io.stderr })
    .showHelpAfterError();
  const asJson = () => !!program.opts().json;

  // ---- add ----
  program
    .command("add")
    .description("add a booking from a forwarded confirmation e-mail (.eml or text, '-' for stdin), or by hand with options")
    .argument("[email]", "path to .eml/.txt, or - to read stdin")
    .option("--airline <code>", "airline code or name: U2, W6, FR, VY, LX, LH, WK")
    .option("--pnr <ref>", "booking reference")
    .option("--last-name <name>", "lead passenger surname")
    .option("--first-name <name>", "lead passenger first name")
    .option("--flight <number...>", 'flight number, e.g. "U2 1234"')
    .option("--from <iata>", "origin airport code")
    .option("--to <iata>", "destination airport code")
    .option("--date <date>", "departure date (YYYY-MM-DD) or local date-time (YYYY-MM-DDTHH:mm)")
    .option("--time <HH:mm>", "local departure time, if --date has none")
    .option("--tz <zone>", "IANA time zone of the origin airport, if it is not known")
    .option("--paid-seat", "you bought a seat (check-in opens earlier on some airlines)")
    .option("--passport-number <n>", "optional; stored encrypted")
    .option("--nationality <cc>", "optional; stored encrypted")
    .option("--passport-expiry <date>", "optional; stored encrypted")
    .option("--dob <date>", "optional date of birth; stored encrypted")
    .option("--issuing-country <cc>", "optional; stored encrypted")
    .action(async (email: string | undefined, o) => {
      let res;
      if (email) {
        const raw = email === "-" ? await (io.readStdin ?? (() => Promise.reject(new UserError("stdin not available"))))() : readInput(email);
        res = await pilot.addBookingFromEmail(raw, { hasPaidSeat: !!o.paidSeat });
      } else {
        const missing = ["airline", "pnr", "lastName", "flight", "from", "to", "date"].filter((k) => !o[k]);
        if (missing.length) throw new UserError(`Give an e-mail file, or all of: ${missing.map((k) => "--" + k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())).join(", ")}`);
        const date = String(o.date);
        const departureLocal = /[T ]\d{1,2}:\d{2}/.test(date) ? date : o.time ? `${date}T${String(o.time).padStart(5, "0")}` : "";
        if (!departureLocal) throw new UserError("Give the local departure time: --date 2027-06-12T07:05 or --date 2027-06-12 --time 07:05");
        res = await pilot.addBooking({
          airline: o.airline,
          pnr: o.pnr,
          lastName: o.lastName,
          firstName: o.firstName,
          flightNo: (o.flight as string[]).join(" "),
          from: o.from,
          to: o.to,
          departureLocal,
          departureTz: o.tz,
          hasPaidSeat: !!o.paidSeat,
        });
      }
      const sensitive = { passportNumber: o.passportNumber, nationality: o.nationality, passportExpiry: o.passportExpiry, dateOfBirth: o.dob, issuingCountry: o.issuingCountry };
      const hasSensitive = Object.values(sensitive).some(Boolean);
      if (hasSensitive) pilot.setSensitive(res.booking.id, sensitive);
      if (asJson()) return json({ ...res, booking: { ...res.booking, sensitive: undefined, hasPassportOnFile: hasSensitive || !!res.booking.sensitive } });
      const b = res.booking.booking;
      const pax = b.passengers.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ");
      ok(`${res.created ? "Added" : "Updated"} ${c.bold(res.newJobs[0]?.airlineName ?? b.airline)} booking ${c.bold(b.pnr)}  ${c.dim(pax)}`);
      const now = pilot.now();
      for (const j of res.newJobs) out(jobLine(j, now, c));
      if (res.newJobs.length === 0) out(c.dim("  (no new flights)"));
      for (const w of res.warnings) warn(w);
      if (hasSensitive) out(c.dim("  Passport details stored encrypted."));
    });

  // ---- list ----
  program
    .command("list")
    .description("show bookings and check-in jobs")
    .action(() => {
      const { bookings, prefs } = pilot.listBookings();
      if (asJson()) return json({ bookings, prefs });
      if (bookings.length === 0) return out(`No bookings yet. Forward-save your confirmation e-mail and run: ${c.bold("checkin-pilot add booking.eml")}`);
      const now = pilot.now();
      for (const b of bookings) {
        const pax = b.booking.passengers.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ");
        out(`${c.bold(b.jobs[0]?.airlineName ?? b.booking.airline)}  ${c.bold(b.booking.pnr)}  ${c.dim(pax)}${b.hasPassportOnFile ? c.dim("  [passport on file, encrypted]") : ""}`);
        for (const j of b.jobs) out(jobLine(j, now, c));
      }
      out(c.dim(`\nSeat preference: ${prefs.seat}${prefs.zone === "front" ? ", near the front" : ""} (free seats only; paid extras always declined)`));
    });

  // ---- due ----
  program
    .command("due")
    .description("check-ins whose online window is open now (what an agent should do next)")
    .option("--include-native", "also list flights the airline checks in itself (SWISS, Lufthansa)")
    .action((o) => {
      const due = pilot.dueCheckins({ includeNative: !!o.includeNative });
      if (asJson()) return json(due);
      if (due.length === 0) return out(c.dim("Nothing due right now."));
      const now = pilot.now().getTime();
      out(c.bold(`${due.length} check-in${due.length > 1 ? "s" : ""} open now`));
      for (const d of due) {
        const pax = d.booking.passengers.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ");
        out(`  ${c.bold(c.yellow(d.jobId))}  ${d.airline.name} ${d.flight.flightNo}  ${d.flight.from} → ${d.flight.to}  ${localTime(d.flight.departureLocal, d.flight.departureTz)}`);
        out(`    booking ${c.bold(d.booking.pnr)} · ${pax}`);
        out(`    window closes ${c.bold(relative(Date.parse(d.window.closesAtUtc), now))} ${c.dim(`(${localTime(d.window.closesAtUtc, d.flight.departureTz)} local)`)}`);
        out(`    seat: ${d.prefs.seat}${d.prefs.zone === "front" ? ", front" : ""}, free seats only · playbook: ${c.cyan(d.playbook)}`);
        out(c.dim(`    next: ${d.nextStep}`));
      }
    });

  // ---- playbook ----
  program
    .command("playbook")
    .description("print the step-by-step check-in playbook for an airline (code or name); no argument lists them")
    .argument("[airline]")
    .action((airline?: string) => {
      if (!airline) {
        const ids = listPlaybooks(io.env);
        return asJson() ? json(ids) : out(ids.join("\n"));
      }
      const p = pilot.getPlaybook(airline);
      if (asJson()) return json(p);
      io.stdout(p.markdown.endsWith("\n") ? p.markdown : p.markdown + "\n");
    });

  // ---- done ----
  program
    .command("done")
    .description("record the boarding pass after check-in: a PDF, an image of the barcode, or the BCBP text")
    .argument("<jobId>")
    .requiredOption("--pass <pdf|png|bcbp...>", "boarding pass file(s) or BCBP string(s); repeat for each passenger")
    .action(async (jobId: string, o) => {
      const results = [];
      for (const v of o.pass as string[]) {
        const input = existsSync(v) ? { path: v } : looksLikeBcbp(v) ? { text: v } : undefined;
        if (!input) throw new UserError(`"${v}" is neither a file nor a BCBP string`);
        results.push(await pilot.recordBoardingPass(jobId, input));
      }
      if (asJson()) return json(results);
      const last = results[results.length - 1]!;
      for (const r of results)
        for (const bp of r.added) {
          const leg = decodeBcbp(bp.bcbp).legs[0]!;
          ok(`Boarding pass for ${c.bold(displayNameFromBcbp(bp.passengerName))}  seat ${c.bold(bp.seat || "-")}  ${c.dim(`${leg.carrier} ${leg.flightNumber} ${leg.from}-${leg.to}, ${bp.barcodeFormat ?? bp.source}`)}`);
        }
      for (const w of results.flatMap((r) => r.warnings)) warn(w);
      ok(`${c.bold(last.job.id)} is ${c.green("checked in")}. Next: ${c.bold(`checkin-pilot wallet ${last.job.id}`)}`);
    });

  // ---- fail ----
  program
    .command("fail")
    .description("mark a check-in as needing the user (captcha, 2FA, passport prompt, paid-only seats ...)")
    .argument("<jobId>")
    .requiredOption("--reason <text>", "what stopped the agent")
    .action((jobId: string, o) => {
      const j = pilot.reportProblem(jobId, o.reason);
      if (asJson()) return json(j);
      warn(`${j.id} needs you: ${o.reason}. Check in yourself before ${localTime(j.closesAtUtc, j.departureTz)} (local).`);
    });

  // ---- wallet ----
  program
    .command("wallet")
    .description("write an Apple Wallet .pkpass for each recorded boarding pass")
    .argument("<jobId>")
    .option("--out <dir>", "output directory (default: <home>/passes)")
    .action((jobId: string, o) => {
      const r = pilot.createWalletPass(jobId, { outDir: o.out });
      if (asJson()) return json(r);
      for (const f of r.files) ok(`Wallet pass written: ${c.bold(f)}`);
      if (r.signed) out(c.dim("  Signed with your Pass Type ID certificate. AirDrop or e-mail it to your iPhone."));
      else warn(r.warning!);
    });

  // ---- remind ----
  program
    .command("remind")
    .description("print reminders that are due (check-in open, last call, final call); --notify also shows a desktop notification")
    .option("--notify", "desktop notification via notify-send (Linux) or osascript (macOS)")
    .action((o) => {
      const reminders = pilot.dueReminders();
      if (asJson()) return json(reminders);
      if (reminders.length === 0) return out(c.dim("No reminders due."));
      for (const r of reminders) {
        out(`${c.bold(c.yellow(r.title))}\n  ${r.message}`);
        if (o.notify) notify(r.title, r.message, io);
      }
    });

  // ---- tick ----
  program
    .command("tick")
    .description("one scheduled run: send due reminders and, with --agent, launch your agent for open check-ins")
    .option("--agent", "launch the agent command when check-ins are due")
    .option("--agent-cmd <cmd>", "agent command (default: $CHECKIN_PILOT_AGENT_CMD or claude -p ...)")
    .option("--notify", "desktop notifications for reminders")
    .action((o) => {
      const reminders = pilot.dueReminders();
      for (const r of reminders) {
        out(`${new Date().toISOString()} reminder ${r.jobId} ${r.kind}: ${r.title}`);
        if (o.notify) notify(r.title, r.message, io);
      }
      if (!o.agent) return;
      const now = pilot.now().getTime();
      const listed = pilot.listBookings().bookings.flatMap((b) => b.jobs);
      const due = pilot.dueCheckins().filter((d) => {
        const j = listed.find((x) => x.id === d.jobId);
        return !j?.agentLaunchedAt || now - Date.parse(j.agentLaunchedAt) > 60 * 60_000;
      });
      if (due.length === 0) return out(`${new Date().toISOString()} no check-ins to hand to the agent`);
      const cmd = o.agentCmd ?? io.env.CHECKIN_PILOT_AGENT_CMD ?? DEFAULT_AGENT_CMD;
      pilot.markAgentLaunched(due.map((d) => d.jobId));
      out(`${new Date().toISOString()} launching agent for ${due.map((d) => d.jobId).join(", ")}`);
      const r = (io.run ?? defaultRun)(cmd, [], { shell: true });
      out(r.stdout.trimEnd());
      out(`${new Date().toISOString()} agent exited with ${r.status}`);
    });

  // ---- schedule ----
  const schedule = program.command("schedule").description("run Checkin Pilot automatically (cron, systemd user timer or launchd)");
  schedule
    .command("install")
    .description("print the schedule entry for your system; add --yes to install it")
    .addOption(new Option("--kind <kind>", "cron, systemd or launchd").choices(["cron", "systemd", "launchd"]))
    .option("--every <minutes>", "how often to run", "5")
    .option("--agent", "also launch your agent when a check-in opens (see skills/checkin-pilot)")
    .option("--yes", "install it now")
    .action((o) => {
      const kind = (o.kind ?? defaultKind()) as ScheduleKind;
      const every = Number(o.every);
      if (!Number.isInteger(every) || every < 1 || every > 59) throw new UserError("--every must be 1-59 minutes");
      const env: Record<string, string> = {};
      if (io.env.CHECKIN_PILOT_HOME) env.CHECKIN_PILOT_HOME = pilot.home;
      if (o.agent) {
        if (io.env.PATH) env.PATH = io.env.PATH;
        if (io.env.CHECKIN_PILOT_AGENT_CMD) env.CHECKIN_PILOT_AGENT_CMD = io.env.CHECKIN_PILOT_AGENT_CMD;
      }
      const plan = planSchedule({
        kind,
        command: [...selfCommand(io), "tick", "--notify", ...(o.agent ? ["--agent"] : [])],
        everyMinutes: every,
        env,
        logFile: join(pilot.home, "tick.log"),
      });
      if (!o.yes) {
        if (asJson()) return json(plan);
        out(plan.instructions);
        out(c.dim("Nothing was installed. Re-run with --yes to install it."));
        return;
      }
      const run = io.run ?? defaultRun;
      pilot.store.ensureHome();
      if (plan.kind === "cron") {
        const current = run("crontab", ["-l"]).stdout;
        if (current.includes("# checkin-pilot")) return ok("A checkin-pilot crontab entry already exists; left it unchanged.");
        const r = run("crontab", ["-"], { input: (current.trimEnd() ? current.trimEnd() + "\n" : "") + plan.cronLine + "\n" });
        if (r.status !== 0) throw new UserError("crontab failed");
        return ok(`Installed crontab entry (every ${every} min). Log: ${join(pilot.home, "tick.log")}`);
      }
      for (const f of plan.files) {
        mkdirSync(dirname(f.path), { recursive: true });
        writeFileSync(f.path, f.content);
        ok(`Wrote ${f.path}`);
      }
      for (const a of plan.activate) {
        const r = run(a[0]!, a.slice(1));
        if (r.status !== 0) throw new UserError(`"${a.join(" ")}" failed`);
      }
      ok(`Installed ${plan.kind} schedule (every ${every} min). Log: ${join(pilot.home, "tick.log")}`);
    });

  // ---- prefs ----
  program
    .command("prefs")
    .description("show or set seat preferences (free seats only; paid extras are always declined)")
    .addOption(new Option("--seat <type>").choices(["window", "aisle", "any"]))
    .addOption(new Option("--zone <zone>", "front: prefer rows near the front").choices(["front", "any"]))
    .action((o) => {
      const prefs = o.seat || o.zone ? pilot.setPrefs({ seat: o.seat, zone: o.zone }) : pilot.getPrefs();
      if (asJson()) return json(prefs);
      out(`seat: ${c.bold(prefs.seat)}  zone: ${c.bold(prefs.zone)}  paid extras: ${c.bold("never")}`);
    });

  // ---- show ----
  program
    .command("show")
    .description("show one booking; --reveal decrypts passport details (never exposed over MCP)")
    .argument("<bookingId>")
    .option("--reveal", "decrypt and print passport details")
    .action((id: string, o) => {
      const all = pilot.listBookings().bookings;
      const b = all.find((x) => x.id === id.toLowerCase() || x.booking.pnr.toLowerCase() === id.toLowerCase());
      if (!b) throw new UserError(`No booking "${id}"`);
      const sensitive = o.reveal ? pilot.revealSensitive(b.id) : undefined;
      if (asJson()) return json({ ...b, sensitive });
      out(`${c.bold(b.booking.pnr)} (${b.id}) · ${b.booking.passengers.map((p) => `${p.firstName} ${p.lastName}`.trim()).join(", ")}`);
      const now = pilot.now();
      for (const j of b.jobs) out(jobLine(j, now, c));
      if (o.reveal) out(sensitive ? Object.entries(sensitive).map(([k, v]) => `  ${k}: ${v}`).join("\n") : c.dim("  no passport details stored"));
      else if (b.hasPassportOnFile) out(c.dim("  passport details on file (encrypted); --reveal to show"));
    });

  // ---- remove ----
  program
    .command("remove")
    .description("delete a booking, its jobs and its Wallet files")
    .argument("<bookingId>")
    .action((id: string) => {
      const r = pilot.removeBooking(id);
      if (asJson()) return json(r);
      ok(`Removed booking ${id} (${r.removedJobs} job(s), ${r.removedFiles} Wallet file(s))`);
    });

  // ---- mcp ----
  program
    .command("mcp")
    .description("run the MCP server on stdio (for Claude Desktop, Claude Code and other MCP clients)")
    .action(async () => {
      const { startStdioServer } = await import("../mcp/server");
      await startStdioServer(pilot); // keeps running while stdin is open
    });

  try {
    await program.parseAsync(argv, { from: "user" });
    return 0;
  } catch (e) {
    if (e instanceof CommanderError) return e.exitCode === 0 || e.code === "commander.helpDisplayed" || e.code === "commander.version" ? 0 : 2;
    if (e instanceof UserError || (e instanceof Error && !io.env.CHECKIN_PILOT_DEBUG)) {
      err(`${c.red("error:")} ${(e as Error).message}`);
      return 1;
    }
    throw e;
  }
}

function readInput(path: string): Buffer {
  if (!existsSync(path)) throw new UserError(`File not found: ${path}`);
  return readFileSync(path);
}

function notify(title: string, message: string, io: CliIO) {
  const run = io.run ?? defaultRun;
  if (process.platform === "darwin") {
    const q = (s: string) => JSON.stringify(s);
    run("osascript", ["-e", `display notification ${q(message)} with title ${q(title)}`]);
  } else if (process.platform === "linux") {
    run("notify-send", ["--app-name=Checkin Pilot", title, message]);
  }
}

export type { JobView, Colors };
