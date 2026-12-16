import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CheckinPilot } from "../core/service";
import { TOOLS, callTool } from "./tools";

export const SERVER_INSTRUCTIONS =
  "Checkin Pilot keeps the user's flight bookings on this machine and tells you when online check-in opens. " +
  "Loop: get_due_checkins -> get_airline_playbook -> check in on the airline's own website with your browser tool, using the user's own login, " +
  "free seats only, no paid extras -> record_boarding_pass -> create_wallet_pass -> tell the user. " +
  "On captcha, 2FA, passport/ID prompts or payment pages: stop, call report_checkin_problem, and tell the user. Never solve or bypass a captcha.";

export function createServer(pilot: CheckinPilot = new CheckinPilot()): McpServer {
  const server = new McpServer({ name: "checkin-pilot", version: "0.1.0" }, { instructions: SERVER_INSTRUCTIONS });
  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      { title: tool.title, description: tool.description, inputSchema: tool.inputSchema, annotations: tool.annotations },
      async (args: Record<string, unknown>) => callTool(pilot, tool.name, args ?? {}),
    );
  }
  return server;
}

/** stdio transport: stdout carries protocol messages only, so nothing else may print to it. */
export async function startStdioServer(pilot: CheckinPilot = new CheckinPilot()): Promise<void> {
  const server = createServer(pilot);
  await server.connect(new StdioServerTransport());
}
