---
name: checkin-pilot
description: Check the user in for their flights when online check-in opens, using Checkin Pilot (local CLI/MCP) and a browser tool, then put the boarding pass in Apple Wallet. Use when the user asks to check in for a flight, asks what check-ins are due, forwards a booking or boarding pass, or when a scheduled run says a check-in is open.
---

# Checkin Pilot: check the user in and deliver the boarding pass

Checkin Pilot stores the user's bookings on this machine and knows when each
airline's online check-in opens. You do the check-in on the airline's own
website with your browser tool, for the user, with the user's own login.

Use the MCP tools if the `checkin-pilot` MCP server is connected
(`get_due_checkins`, `get_airline_playbook`, `record_boarding_pass`,
`create_wallet_pass`, `report_checkin_problem`, `add_booking_from_email`,
`add_booking`, `list_bookings`). Otherwise use the CLI with `--json`
(`checkin-pilot --json due`, and so on). Both do the same thing.

## Hard rules

- **Only the user's own bookings**, on the airline's own website or app, in
  the user's signed-in browser session. If a login is needed and the user is
  not signed in, stop and ask. Never ask for a password in the chat.
- **Never pay for anything.** Decline seats, bags, priority, insurance and all
  other extras. Free seats only, chosen by the stored preference when a free
  choice exists.
- **Never solve or bypass a captcha**, bot check, 2FA or e-mail/SMS code, or
  identity/face verification. Stop and report it.
- **Passport/ID forms:** if fields are empty, stop and hand over. Never type
  document data from memory and never guess.
- **Do not change the booking.**
- **Ryanair:** only if the user has explicitly asked for automated check-in on
  Ryanair; read the terms note at the top of the Ryanair playbook first.
- **SWISS / Lufthansa:** do not check in; the airline does it for free.
  Help the user switch on the airline's automatic check-in (playbook
  `swiss-lufthansa`).
- No airline playbook has been verified on a live booking yet ("last
  verified: never"). Trust the live page over the playbook, and say so when
  something differs.

## The loop

1. **What is due?** `get_due_checkins` (CLI: `checkin-pilot --json due`).
   Empty: tell the user nothing is due, show `list_bookings` if useful, stop.
2. For each due item, oldest deadline first (`window.closesInMinutes`):
   1. **Read the playbook:** `get_airline_playbook` with the item's
      `playbook` (CLI: `checkin-pilot playbook <id>`). Read all of it.
   2. **Check in** with your browser tool following the playbook: booking
      reference `booking.pnr`, surname `booking.lastName`, **all**
      `booking.passengers`, only the flight in `flight`. Seat: free only,
      matching `prefs.seat` / `prefs.zone` if a free choice is offered.
   3. **Get the boarding pass:** download the PDF; if there is none, take a
      clear PNG screenshot of each barcode.
   4. **Record it:** `record_boarding_pass` with `job_id` and `file_path`
      (CLI: `checkin-pilot done <jobId> --pass <file>`; repeat `--pass` per
      passenger file). Read any `warnings` (wrong date, flight or PNR) and
      tell the user.
   5. **Wallet:** `create_wallet_pass` with `job_id` (CLI:
      `checkin-pilot wallet <jobId>`). If the result says UNSIGNED, tell the
      user that Wallet will not open it until they configure an Apple Pass
      Type ID certificate, and that the airline PDF is the pass to use.
3. **If you are stopped** (captcha, 2FA, document form, payment, error after
   two retries, anything unclear): `report_checkin_problem` with a short
   reason (CLI: `checkin-pilot fail <jobId> --reason "..."`), then tell the
   user what you saw and the deadline (`window.closesAtUtc`, convert to the
   airport's local time `flight.departureTz`).
4. **Tell the user**, briefly: flight, passengers, seats, where the PDF and
   `.pkpass` are, any warnings, and anything they must still do (for
   example a document check at the airport).

## Adding bookings

- The user forwards or saves a confirmation e-mail: `add_booking_from_email`
  with `file_path` (or `email_text`). CLI: `checkin-pilot add booking.eml`.
- If parsing fails, ask for the missing fields and use `add_booking` (one call
  per flight; the same PNR merges). CLI:
  `checkin-pilot add --airline U2 --pnr K7Q2ZX --last-name Doe --flight "U2 1234" --from GVA --to LGW --date 2027-07-01T06:45`.
- If the user bought a seat on Ryanair, Wizz Air or Vueling, pass
  `has_paid_seat` (check-in opens earlier).

## Scheduled runs (check in the moment the window opens)

The simplest way: let Checkin Pilot wake the agent.

```bash
# Prints a systemd user timer (Linux), launchd agent (macOS) or crontab line
# that runs `checkin-pilot tick --notify --agent` every 5 minutes.
checkin-pilot schedule install --agent          # review what it prints
checkin-pilot schedule install --agent --yes    # install it
```

`tick` sends due reminders (desktop notification) and, when a check-in is
due, launches the agent command once per job per hour. The default command is
`claude -p "Use the checkin-pilot skill: ..."`. Set your own with
`CHECKIN_PILOT_AGENT_CMD`, for example to pre-approve the tools the headless
run needs:

```bash
export CHECKIN_PILOT_AGENT_CMD='claude -p "Use the checkin-pilot skill to process all due check-ins." --allowedTools "mcp__checkin-pilot,mcp__claude-in-chrome"'
```

Plain cron, without `tick`:

```cron
*/5 * * * * checkin-pilot --json due | grep -q '"jobId"' && claude -p "Use the checkin-pilot skill to process all due check-ins." >> ~/.checkin-pilot/agent.log 2>&1
```

(That version launches every 5 minutes while something is due; `tick --agent`
avoids that.)

Notes for unattended runs:
- The browser tool must be available to the headless run and already signed in
  to the airline account. If it is not, the run stops at the login and reports
  it; the user still gets reminders until the window closes.
- The machine has to be awake when check-in opens. For easyJet (30 days) that
  rarely matters; for 24-hour airlines it does.

## Installing this skill

Copy this folder to `~/.claude/skills/checkin-pilot/` (personal) or
`.claude/skills/checkin-pilot/` in a project.
