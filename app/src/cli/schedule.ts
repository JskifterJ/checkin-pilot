import { join } from "node:path";
import { homedir } from "node:os";

export type ScheduleKind = "cron" | "systemd" | "launchd";

export interface ScheduleSpec {
  kind: ScheduleKind;
  /** Full command that runs one tick, e.g. "/usr/bin/node /opt/checkin-pilot/dist/cli.js tick". */
  command: string[];
  everyMinutes: number;
  env: Record<string, string>;
  logFile: string;
}

export interface ScheduleFile {
  path: string;
  content: string;
}

export interface SchedulePlan {
  kind: ScheduleKind;
  /** Text to show the user. */
  instructions: string;
  /** Files to write when installing. */
  files: ScheduleFile[];
  /** Commands to run after writing files (argv arrays). For cron, the line is merged into the crontab instead. */
  activate: string[][];
  cronLine?: string;
}

export const defaultKind = (): ScheduleKind => (process.platform === "darwin" ? "launchd" : process.platform === "linux" ? "systemd" : "cron");

const shellQuote = (s: string) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);

export function planSchedule(spec: ScheduleSpec): SchedulePlan {
  const cmd = spec.command.map(shellQuote).join(" ");
  const envPrefix = Object.entries(spec.env).map(([k, v]) => `${k}=${shellQuote(v)}`).join(" ");
  if (spec.kind === "cron") {
    const line = `*/${spec.everyMinutes} * * * * ${envPrefix ? envPrefix + " " : ""}${cmd} >> ${shellQuote(spec.logFile)} 2>&1 # checkin-pilot`;
    return {
      kind: "cron",
      cronLine: line,
      files: [],
      activate: [],
      instructions: `Add this line to your crontab (crontab -e):\n\n${line}\n`,
    };
  }
  if (spec.kind === "systemd") {
    const dir = join(homedir(), ".config", "systemd", "user");
    const service = [
      "[Unit]",
      "Description=Checkin Pilot: reminders and agent check-ins when online check-in opens",
      "",
      "[Service]",
      "Type=oneshot",
      ...Object.entries(spec.env).map(([k, v]) => `Environment=${k}=${v}`),
      `ExecStart=${cmd}`,
      `StandardOutput=append:${spec.logFile}`,
      `StandardError=append:${spec.logFile}`,
      "",
    ].join("\n");
    const timer = [
      "[Unit]",
      "Description=Run Checkin Pilot every few minutes",
      "",
      "[Timer]",
      "OnBootSec=2min",
      `OnUnitActiveSec=${spec.everyMinutes}min`,
      "Persistent=true",
      "",
      "[Install]",
      "WantedBy=timers.target",
      "",
    ].join("\n");
    const files = [
      { path: join(dir, "checkin-pilot.service"), content: service },
      { path: join(dir, "checkin-pilot.timer"), content: timer },
    ];
    return {
      kind: "systemd",
      files,
      activate: [
        ["systemctl", "--user", "daemon-reload"],
        ["systemctl", "--user", "enable", "--now", "checkin-pilot.timer"],
      ],
      instructions:
        files.map((f) => `# ${f.path}\n${f.content}`).join("\n") +
        "\nThen run:\n  systemctl --user daemon-reload\n  systemctl --user enable --now checkin-pilot.timer\n",
    };
  }
  const path = join(homedir(), "Library", "LaunchAgents", "app.checkinpilot.tick.plist");
  const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>app.checkinpilot.tick</string>
  <key>ProgramArguments</key>
  <array>
${spec.command.map((a) => `    <string>${xml(a)}</string>`).join("\n")}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
${Object.entries(spec.env).map(([k, v]) => `    <key>${xml(k)}</key><string>${xml(v)}</string>`).join("\n")}
  </dict>
  <key>StartInterval</key><integer>${spec.everyMinutes * 60}</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>${xml(spec.logFile)}</string>
  <key>StandardErrorPath</key><string>${xml(spec.logFile)}</string>
</dict>
</plist>
`;
  return {
    kind: "launchd",
    files: [{ path, content: plist }],
    activate: [["launchctl", "load", "-w", path]],
    instructions: `# ${path}\n${plist}\nThen run:\n  launchctl load -w ${path}\n`,
  };
}
