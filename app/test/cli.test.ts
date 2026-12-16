import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDevCertificates } from "../src/wallet/devCerts";
import { SAMPLE_BCBP, EASYJET_EML, NOW_OPEN, barcodePng, boardingPassPdf, cli, tempHome } from "./helpers";

let home: string;
let cleanup: () => void;
let env: NodeJS.ProcessEnv;
beforeEach(() => {
  ({ home, cleanup } = tempHome());
  env = { CHECKIN_PILOT_HOME: home, CHECKIN_PILOT_NOW: "2027-02-16T12:00:00Z", PATH: process.env.PATH };
});
afterEach(() => cleanup());

describe("checkin-pilot CLI", () => {
  it("runs the whole loop: add -> list -> due -> playbook -> done -> wallet", async () => {
    const add = await cli(["add", EASYJET_EML], env);
    expect(add.code).toBe(0);
    expect(add.stdout).toContain("Added easyJet booking TST4QZ7");
    expect(add.stdout).toMatch(/tst4qz7-1\s+U2 1418\s+BSL → LGW\s+Sat 12 Jun 07:05\s+scheduled\s+opens in 85d/);

    const list = await cli(["list"], env);
    expect(list.stdout).toContain("tst4qz7-2");

    expect((await cli(["due"], env)).stdout).toContain("Nothing due right now.");
    const openEnv = { ...env, CHECKIN_PILOT_NOW: NOW_OPEN };
    const due = await cli(["due"], openEnv);
    expect(due.stdout).toContain("1 check-in open now");
    expect(due.stdout).toContain("window closes in 29d 21h");

    const pb = await cli(["playbook", "U2"], openEnv);
    expect(pb.stdout).toMatch(/^---\nairline: easyJet/);
    expect(pb.stdout).toContain("last_verified: never");

    const png = join(home, "pass.png");
    writeFileSync(png, await barcodePng(SAMPLE_BCBP));
    const done = await cli(["done", "tst4qz7-1", "--pass", png], openEnv);
    expect(done.code).toBe(0);
    expect(done.stdout).toContain("Boarding pass for TESTPERSON/ALEX MR  seat 12A");
    expect(done.stdout).toContain("tst4qz7-1 is checked in");

    const wallet = await cli(["wallet", "tst4qz7-1"], openEnv);
    expect(wallet.code).toBe(0);
    expect(wallet.stdout).toContain("UNSIGNED pass");
    const file = join(home, "passes", "tst4qz7-1-testperson-alex-mr.pkpass");
    const zip = unzipSync(readFileSync(file));
    expect(Object.keys(zip).sort()).toEqual(["icon.png", "icon@2x.png", "icon@3x.png", "manifest.json", "pass.json"]);
    const pass = JSON.parse(Buffer.from(zip["pass.json"]!).toString());
    expect(pass.barcodes[0].message).toBe(SAMPLE_BCBP);
    expect(pass.boardingPass.secondaryFields[0].value).toBe("Alex Testperson");

    const after = await cli(["list"], openEnv);
    expect(after.stdout).toMatch(/tst4qz7-1.*checked in/);
  });

  it("adds a booking by hand with a two-token flight number and --date/--time", async () => {
    const r = await cli(["add", "--airline", "U2", "--pnr", "k7q2zx", "--last-name", "Example", "--flight", "U2", "1234", "--from", "GVA", "--to", "LGW", "--date", "2027-07-01", "--time", "6:45"], env);
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/k7q2zx-1\s+U2 1234\s+GVA → LGW\s+Thu 1 Jul 06:45/);
    const json = JSON.parse((await cli(["--json", "list"], env)).stdout);
    expect(json.bookings[0].booking.flights[0]).toEqual({ flightNo: "U2 1234", from: "GVA", to: "LGW", departureLocal: "2027-07-01T06:45", departureTz: "Europe/Zurich" });
  });

  it("reads an e-mail from stdin and keeps passport fields out of list output", async () => {
    const r = await cli(["add", "-", "--passport-number", "P0000001"], env, { stdin: readFileSync(EASYJET_EML, "utf8") });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Passport details stored encrypted.");
    expect((await cli(["--json", "list"], env)).stdout).not.toContain("P0000001");
    expect((await cli(["show", "tst4qz7", "--reveal"], env)).stdout).toContain("passportNumber: P0000001");
  });

  it("records a PDF boarding pass and BCBP text", async () => {
    const openEnv = { ...env, CHECKIN_PILOT_NOW: NOW_OPEN };
    await cli(["add", EASYJET_EML], openEnv);
    const pdf = join(home, "bp.pdf");
    writeFileSync(pdf, await boardingPassPdf([SAMPLE_BCBP]));
    const json = JSON.parse((await cli(["--json", "done", "tst4qz7-1", "--pass", pdf], openEnv)).stdout);
    expect(json[0].added[0]).toMatchObject({ source: "pdf", seat: "12A", barcodeFormat: "PDF417" });
    const second = SAMPLE_BCBP.replace("TESTPERSON/ALEX MR  ", "EXAMPLE/SAM MS      ");
    const r = await cli(["done", "tst4qz7-1", "--pass", second], openEnv);
    expect(r.stdout).toContain("EXAMPLE/SAM MS");
    expect(JSON.parse((await cli(["--json", "list"], openEnv)).stdout).bookings[0].jobs[0].boardingPasses).toHaveLength(2);
  });

  it("refuses a boarding pass for another route", async () => {
    await cli(["add", EASYJET_EML], env);
    const r = await cli(["done", "tst4qz7-2", "--pass", SAMPLE_BCBP], env);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("does not match flight U2 1419 LGW-BSL");
  });

  it("signs the pass when certificates are configured", async () => {
    await cli(["add", EASYJET_EML], env);
    await cli(["done", "tst4qz7-1", "--pass", SAMPLE_BCBP], env);
    const certs = createDevCertificates("pass.test.checkinpilot", "TEAM123456");
    const signedEnv = {
      ...env,
      PASS_TYPE_IDENTIFIER: "pass.test.checkinpilot",
      APPLE_TEAM_ID: "TEAM123456",
      PASS_SIGNER_CERT_PEM: certs.signerCert,
      PASS_SIGNER_KEY_PEM: certs.signerKey,
      APPLE_WWDR_CERT_PEM: certs.wwdr,
    };
    const r = await cli(["--json", "wallet", "tst4qz7-1", "--out", join(home, "out")], signedEnv);
    const res = JSON.parse(r.stdout);
    expect(res.signed).toBe(true);
    expect(Object.keys(unzipSync(readFileSync(res.files[0])))).toContain("signature");
  });

  it("fails cleanly on unknown ids and missing options", async () => {
    expect((await cli(["wallet", "nope-1"], env)).stderr).toContain('No check-in job "nope-1"');
    const r = await cli(["add", "--airline", "U2"], env);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("--pnr");
    expect((await cli(["bogus"], env)).code).toBe(2);
  });

  it("records problems with fail and shows them in list", async () => {
    await cli(["add", EASYJET_EML], env);
    const openEnv = { ...env, CHECKIN_PILOT_NOW: NOW_OPEN };
    await cli(["fail", "tst4qz7-1", "--reason", "captcha on login"], openEnv);
    expect((await cli(["list"], openEnv)).stdout).toMatch(/tst4qz7-1.*needs you.*captcha on login/);
    expect((await cli(["due"], openEnv)).stdout).toContain("Nothing due");
  });

  it("prints reminders once", async () => {
    await cli(["add", EASYJET_EML], env);
    const openEnv = { ...env, CHECKIN_PILOT_NOW: NOW_OPEN };
    expect((await cli(["remind"], openEnv)).stdout).toContain("Check-in is open: U2 1418 BSL-LGW");
    expect((await cli(["remind"], openEnv)).stdout).toContain("No reminders due.");
  });

  it("schedule install prints cron, systemd and launchd entries without installing", async () => {
    const run = vi.fn();
    const cron = await cli(["schedule", "install", "--kind", "cron"], env, { run });
    expect(cron.stdout).toContain(`*/5 * * * * CHECKIN_PILOT_HOME=${home} /usr/bin/node /opt/checkin-pilot/dist/cli.js tick --notify >>`);
    expect(cron.stdout).toContain("Nothing was installed");
    const systemd = await cli(["schedule", "install", "--kind", "systemd", "--every", "10", "--agent"], env, { run });
    expect(systemd.stdout).toContain("OnUnitActiveSec=10min");
    expect(systemd.stdout).toContain("ExecStart=/usr/bin/node /opt/checkin-pilot/dist/cli.js tick --notify --agent");
    const launchd = await cli(["schedule", "install", "--kind", "launchd"], env, { run });
    expect(launchd.stdout).toContain("<key>StartInterval</key><integer>300</integer>");
    expect(run).not.toHaveBeenCalled();
  });

  it("schedule install --yes merges into the crontab once", async () => {
    let crontab = "0 1 * * * backup\n";
    const run = vi.fn((cmd: string, args: string[], opts?: { input?: string }) => {
      if (cmd === "crontab" && args[0] === "-l") return { status: 0, stdout: crontab };
      if (cmd === "crontab" && args[0] === "-") return (crontab = opts!.input!), { status: 0, stdout: "" };
      throw new Error(`unexpected ${cmd}`);
    });
    expect((await cli(["schedule", "install", "--kind", "cron", "--yes"], env, { run })).stdout).toContain("Installed crontab entry");
    expect(crontab).toMatch(/^0 1 \* \* \* backup\n\*\/5 .* # checkin-pilot\n$/);
    expect((await cli(["schedule", "install", "--kind", "cron", "--yes"], env, { run })).stdout).toContain("already exists");
  });

  it("tick --agent launches the agent once per due job per hour", async () => {
    await cli(["add", EASYJET_EML], env);
    const openEnv = { ...env, CHECKIN_PILOT_NOW: NOW_OPEN };
    const run = vi.fn(() => ({ status: 0, stdout: "agent ran" }));
    const first = await cli(["tick", "--agent", "--agent-cmd", "my-agent"], openEnv, { run });
    expect(first.stdout).toContain("launching agent for tst4qz7-1");
    expect(run).toHaveBeenCalledWith("my-agent", [], { shell: true });
    const second = await cli(["tick", "--agent", "--agent-cmd", "my-agent"], openEnv, { run });
    expect(second.stdout).toContain("no check-ins to hand to the agent");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("prefs and remove", async () => {
    expect((await cli(["prefs", "--seat", "window", "--zone", "front"], env)).stdout).toContain("seat: window  zone: front  paid extras: never");
    await cli(["add", EASYJET_EML], env);
    await cli(["done", "tst4qz7-1", "--pass", SAMPLE_BCBP], env);
    await cli(["wallet", "tst4qz7-1"], env);
    const file = join(home, "passes", "tst4qz7-1-testperson-alex-mr.pkpass");
    expect(existsSync(file)).toBe(true);
    expect((await cli(["remove", "tst4qz7"], env)).stdout).toContain("2 job(s), 1 Wallet file(s)");
    expect(existsSync(file)).toBe(false);
  });
});
