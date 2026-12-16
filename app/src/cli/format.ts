import { DateTime } from "luxon";
import pc from "picocolors";
import type { JobState, JobView } from "../core/service";

export type Colors = ReturnType<typeof pc.createColors>;

export function colorsFor(env: NodeJS.ProcessEnv, isTTY: boolean): Colors {
  const enabled = !env.NO_COLOR && (env.FORCE_COLOR ? env.FORCE_COLOR !== "0" : isTTY);
  return pc.createColors(enabled);
}

/** "in 3d 4h", "in 25m", "2h 10m ago". */
export function relative(targetMs: number, nowMs: number): string {
  const diff = targetMs - nowMs;
  const abs = Math.abs(diff);
  const d = Math.floor(abs / 86_400_000);
  const h = Math.floor((abs % 86_400_000) / 3_600_000);
  const m = Math.floor((abs % 3_600_000) / 60_000);
  const text = d > 0 ? `${d}d${h ? ` ${h}h` : ""}` : h > 0 ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
  return diff >= 0 ? `in ${text}` : `${text} ago`;
}

/** Wall-clock time at the airport, e.g. "Sat 12 Jun 07:05". */
export function localTime(isoUtcOrLocal: string, zone: string): string {
  const dt = /[zZ]|[+-]\d{2}:\d{2}$/.test(isoUtcOrLocal)
    ? DateTime.fromISO(isoUtcOrLocal).setZone(zone)
    : DateTime.fromISO(isoUtcOrLocal, { zone });
  return dt.toFormat("ccc d LLL HH:mm");
}

export function stateLabel(state: JobState, c: Colors): string {
  switch (state) {
    case "due":
      return c.bold(c.yellow("DUE NOW"));
    case "checkedIn":
      return c.green("checked in");
    case "needsUser":
      return c.red("needs you");
    case "missed":
      return c.red("window closed");
    case "native":
      return c.blue("airline auto check-in");
    case "cancelled":
      return c.dim("cancelled");
    default:
      return c.cyan("scheduled");
  }
}

export function jobLine(j: JobView, now: Date, c: Colors): string {
  const active = j.state === "scheduled" || j.state === "due" || j.state === "needsUser" || j.state === "native";
  const when = !active
    ? ""
    : j.window === "notYetOpen"
      ? `opens ${relative(Date.parse(j.opensAtUtc), now.getTime())}`
      : j.window === "open"
        ? `closes ${relative(Date.parse(j.closesAtUtc), now.getTime())}`
        : "";
  return "  " + [
    c.bold(j.id.padEnd(12)),
    j.flightNo.padEnd(9),
    `${j.from} → ${j.to}`.padEnd(11),
    localTime(j.departureLocal, j.departureTz).padEnd(18),
    stateLabel(j.state, c),
    when ? c.dim(` ${when}`) : "",
    j.problem && j.state !== "checkedIn" ? c.red(` (${j.problem.reason})`) : "",
  ].filter(Boolean).join(" ");
}
