import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CheckinPilot } from "../src/core/service";
import { createServer } from "../src/mcp/server";
import { TOOLS, callTool } from "../src/mcp/tools";
import { SAMPLE_BCBP, EASYJET_EML, NOW_OPEN, barcodePng, tempHome } from "./helpers";

let home: string;
let cleanup: () => void;
let pilot: CheckinPilot;
beforeEach(() => {
  ({ home, cleanup } = tempHome());
  pilot = new CheckinPilot({ home, now: () => new Date(NOW_OPEN), env: {} });
});
afterEach(() => cleanup());

const data = (r: { content: Array<{ text: string }> }) => {
  const t = r.content[0]!.text;
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
};

describe("MCP tool handlers", () => {
  it("exposes the documented tools with descriptions", () => {
    expect(TOOLS.map((t) => t.name)).toEqual([
      "add_booking_from_email",
      "add_booking",
      "list_bookings",
      "get_due_checkins",
      "get_airline_playbook",
      "record_boarding_pass",
      "create_wallet_pass",
      "report_checkin_problem",
    ]);
    for (const t of TOOLS) expect(t.description.length).toBeGreaterThan(80);
  });

  it("runs the agent loop through tool calls", async () => {
    const added = data(await callTool(pilot, "add_booking_from_email", { email_text: readFileSync(EASYJET_EML, "utf8") }));
    expect(added.newJobs.map((j: { jobId: string }) => j.jobId)).toEqual(["tst4qz7-1", "tst4qz7-2"]);

    const due = data(await callTool(pilot, "get_due_checkins"));
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ jobId: "tst4qz7-1", playbook: "easyjet", airline: { code: "U2" } });

    const playbook = data(await callTool(pilot, "get_airline_playbook", { airline: due[0].playbook }));
    expect(playbook).toContain("# easyJet check-in playbook");

    const png = (await barcodePng(SAMPLE_BCBP, "azteccode")).toString("base64");
    const rec = data(await callTool(pilot, "record_boarding_pass", { job_id: "tst4qz7-1", image_base64: `data:image/png;base64,${png}` }));
    expect(rec).toMatchObject({ jobId: "tst4qz7-1", state: "checkedIn", recorded: [{ passenger: "TESTPERSON/ALEX MR", seat: "12A", format: "Aztec" }], warnings: [] });

    const wallet = data(await callTool(pilot, "create_wallet_pass", { job_id: "tst4qz7-1" }));
    expect(wallet.signed).toBe(false);
    expect(wallet.warning).toMatch(/UNSIGNED/);
    expect(wallet.files[0]).toMatch(/passes\/tst4qz7-1-testperson-alex-mr\.pkpass$/);

    expect(data(await callTool(pilot, "get_due_checkins"))).toEqual([]);
  });

  it("adds a manual booking and reports problems", async () => {
    const r = data(await callTool(pilot, "add_booking", { airline: "Vueling", pnr: "VYTEST", last_name: "Example", flight_number: "VY 6201", from: "BCN", to: "ZRH", departure_local: "2027-05-14T07:00" }));
    expect(r.newJobs[0]).toMatchObject({ jobId: "vytest-1", opensAtUtc: "2027-05-13T05:00:00.000Z", state: "due" });
    const p = data(await callTool(pilot, "report_checkin_problem", { job_id: "vytest-1", reason: "captcha" }));
    expect(p).toMatchObject({ state: "needsUser", tellUser: "Check-in for VY 6201 needs you: captcha" });
  });

  it("returns errors as isError results, not exceptions", async () => {
    const r = await callTool(pilot, "create_wallet_pass", { job_id: "missing-1" });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toContain('No check-in job "missing-1"');
    expect((await callTool(pilot, "record_boarding_pass", { job_id: "x" })).isError).toBe(true);
  });

  it("never returns passport data", async () => {
    await callTool(pilot, "add_booking_from_email", { file_path: EASYJET_EML });
    pilot.setSensitive("tst4qz7", { passportNumber: "SECRET123" });
    for (const name of ["list_bookings", "get_due_checkins"]) {
      const r = await callTool(pilot, name);
      expect(r.content[0]!.text).not.toContain("SECRET123");
    }
    expect(data(await callTool(pilot, "list_bookings")).bookings[0].hasPassportOnFile).toBe(true);
  });
});

describe("MCP server over a transport", () => {
  it("lists tools and answers a call", async () => {
    const server = createServer(pilot);
    const client = new Client({ name: "test", version: "0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(8);
    const rec = tools.find((t) => t.name === "record_boarding_pass")!;
    expect(rec.inputSchema.required).toEqual(["job_id"]);
    expect(client.getInstructions()).toContain("Never solve or bypass a captcha");
    const res = await client.callTool({ name: "list_bookings", arguments: {} });
    expect(JSON.parse((res.content as Array<{ text: string }>)[0]!.text)).toEqual({ prefs: { seat: "any", zone: "any", allowPaidExtras: false }, bookings: [] });
    await client.close();
  });
});
