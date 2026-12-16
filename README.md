# Checkin Pilot

**Your own agent checks you in the second check-in opens and puts the boarding
pass in your Wallet.** Open source, runs on your machine, your booking and
passport data never leave it.

Checkin Pilot is a small local tool plus an [MCP](https://modelcontextprotocol.io)
server and a Claude Code skill. It reads your booking confirmation, knows when
each airline's online check-in opens, wakes your AI agent at that moment, hands
it a step-by-step playbook for the airline's own website, and turns the
boarding pass it downloads into an Apple Wallet pass.

No account, no cloud, no scraping service: **your** agent, on **your** booking,
with **your** login.

> Status: early (v0.1). Scheduling, e-mail parsing, barcode reading and Wallet
> passes are tested (100 tests). **easyJet was run end to end on a real booking
> on 2026-12-16**: French confirmation e-mail → schedule → booking lookup on
> easyjet.com without a password → boarding-pass PDF → Wallet pass. The
> check-in click itself has not been seen live yet (that booking was already
> checked in). Other playbooks are unverified; see [Supported airlines](#supported-airlines).
>
> 🎬 62-second demo: [marketing/video/demo.mp4](marketing/video/demo.mp4)

## 60-second quickstart

Not on npm yet, so install from source (Node 22+):

```bash
git clone https://github.com/JskifterJ/checkin-pilot.git
cd checkin-pilot/app
npm install && npm run build && npm link   # puts `checkin-pilot` on your PATH

npm run demo                               # 20-second tour with synthetic data
```

Then with your own booking:

```bash
checkin-pilot add ~/Downloads/booking.eml   # save the confirmation e-mail as .eml (or pipe text: add -)
checkin-pilot list                          # flights and when check-in opens
checkin-pilot prefs --seat window           # free seats only, paid extras always declined

# Let your agent do the check-in
claude mcp add checkin-pilot -- checkin-pilot mcp
cp -r ../skills/checkin-pilot ~/.claude/skills/
checkin-pilot schedule install --agent      # prints a systemd/launchd/cron entry; add --yes to install
```

No e-mail? Add a flight by hand:

```bash
checkin-pilot add --airline U2 --pnr K7Q2ZX --last-name Doe --flight U2 1234 --from GVA --to LGW --date 2027-07-01T06:45
```

## How it works

```mermaid
flowchart LR
  E["Booking e-mail<br/>(.eml / text)"] -->|checkin-pilot add| S[("Local store<br/>~/.checkin-pilot")]
  S --> T{"tick every 5 min:<br/>check-in open?"}
  T -->|reminder| U["You<br/>(desktop notification)"]
  T -->|yes, --agent| A["Your agent<br/>Claude Code + browser tool"]
  A -->|get_airline_playbook| P["Playbook<br/>playbooks/easyjet.md"]
  A -->|"checks in on the airline's site<br/>with your own login, free seats only"| W["airline website"]
  A -->|"boarding pass PDF/PNG<br/>record_boarding_pass"| S
  S -->|create_wallet_pass| K[".pkpass<br/>Apple Wallet"]
  A -->|"captcha / 2FA / passport form:<br/>stop and tell you"| U
```

1. **Add** a booking: the e-mail parser handles easyJet, Wizz Air and a generic
   fallback (Ryanair, Vueling, SWISS, Lufthansa, Edelweiss flight numbers). It
   never guesses: a missing time zone or reference means it asks.
2. **Schedule**: each flight becomes a job with the exact UTC instant online
   check-in opens and closes (timezone and DST correct).
3. **Due**: when the window opens, `checkin-pilot due` (MCP:
   `get_due_checkins`) lists what to do, with your seat preference.
4. **Check in**: your agent follows the airline's playbook in its browser. It
   picks free seats only, declines every paid extra, and **stops and asks you**
   on captchas, 2FA, identity checks and passport forms. It never tries to
   solve or bypass a captcha.
5. **Boarding pass**: `checkin-pilot done <job> --pass boarding-pass.pdf` reads
   the PDF417/Aztec/QR barcode locally (PDF or image) and checks it against the
   booking.
6. **Wallet**: `checkin-pilot wallet <job>` writes a `.pkpass` with the
   airline's barcode byte for byte.

### Commands

| Command | What it does |
|---|---|
| `add <file.eml\|->` / `add --airline ... --pnr ...` | Add a booking (re-adding merges flights) |
| `list` · `show <booking> [--reveal]` · `remove <booking>` | View, reveal encrypted passport fields, delete |
| `due` | Check-ins open right now |
| `playbook [airline]` | Print an airline playbook (no argument: list) |
| `done <job> --pass <pdf\|png\|bcbp>` | Record the boarding pass (repeat `--pass` per passenger) |
| `fail <job> --reason "..."` | Agent hands over to you |
| `wallet <job> [--out dir]` | Write the `.pkpass` |
| `remind [--notify]` · `tick [--agent]` | Reminders; one scheduled run |
| `schedule install [--kind cron\|systemd\|launchd] [--agent] [--yes]` | Run it automatically |
| `prefs [--seat window\|aisle\|any] [--zone front\|any]` | Seat preference (free seats only) |
| `mcp` | MCP server on stdio |

Add `--json` to any command for machine-readable output.
`CHECKIN_PILOT_HOME` moves the data directory; `CHECKIN_PILOT_NOW` fakes the
clock (demos, tests).

## Use it from your agent (MCP)

**Claude Code**

```bash
claude mcp add checkin-pilot -- checkin-pilot mcp
cp -r skills/checkin-pilot ~/.claude/skills/     # the skill that runs the whole loop
```

**Claude Desktop** (`claude_desktop_config.json`), or any MCP client:

```json
{
  "mcpServers": {
    "checkin-pilot": {
      "command": "checkin-pilot",
      "args": ["mcp"]
    }
  }
}
```

If `checkin-pilot` is not on the client's PATH, use
`"command": "node", "args": ["/absolute/path/to/checkin-pilot/app/dist/cli.js", "mcp"]`.

Tools: `add_booking_from_email`, `add_booking`, `list_bookings`,
`get_due_checkins`, `get_airline_playbook`, `record_boarding_pass`,
`create_wallet_pass`, `report_checkin_problem`. The agent also needs a browser
tool (for example Claude in Chrome or a Playwright MCP server) signed in to
your airline account.

The skill in [`skills/checkin-pilot/SKILL.md`](skills/checkin-pilot/SKILL.md)
describes the loop and a scheduled-run recipe (`tick --agent` launches
`claude -p` when a check-in opens).

## Supported airlines

| Airline | Online check-in opens | Closes | How | Playbook status |
|---|---|---|---|---|
| easyJet (U2/DS/EC) | 30 days before | 2 h | agent | **partly verified 2026-12-16**: booking lookup + boarding pass on a real booking; check-in click not yet seen |
| Wizz Air (W6) | 24 h (30 days with paid seat) | 3 h | agent | written from public info, **not verified live** |
| Ryanair (FR) | 24 h (60 days with paid seat) | 2 h | agent, **at your own risk** (terms restrict automated access; read the playbook) | written from public info, **not verified live** |
| Vueling (VY) | depends on fare; scheduled at 24 h | ~50 min | agent | written from public info, **not verified live** |
| SWISS (LX), Lufthansa (LH) | 23 h | not confirmed | **use the airline's own free auto check-in**; Checkin Pilot reminds you | recommendation only |
| Edelweiss (WK) | 23 h (sources say 23 or 30) | 1 h (placeholder) | agent, generic playbook | generic rules only |
| Anything else | | | not yet | [request an airline](.github/ISSUE_TEMPLATE/request-an-airline.yml) |

Times come from the airlines' help pages as collected in
[`docs/research.md`](docs/research.md) §2. Every playbook says
`last_verified: never` until someone checks in with it and updates it
([CONTRIBUTING.md](CONTRIBUTING.md)).

## Apple Wallet

Without an Apple Developer Pass Type ID certificate, `wallet` writes an
**unsigned** `.pkpass` and says so: it contains the right barcode, but Apple
Wallet will not open it until it is signed. To sign, set
`PASS_TYPE_IDENTIFIER`, `APPLE_TEAM_ID`, `PASS_SIGNER_CERT_PATH`,
`PASS_SIGNER_KEY_PATH` (+ `PASS_SIGNER_KEY_PASSPHRASE`) and
`APPLE_WWDR_CERT_PATH`; step-by-step in [`app/README.md`](app/README.md#apple-wallet-setup).
Either way, keep the airline's own boarding pass as your primary document.

## Privacy

- Everything lives in `~/.checkin-pilot/` (or `CHECKIN_PILOT_HOME`): a JSON
  store (mode 0600) and the Wallet files. Delete a booking with
  `checkin-pilot remove`, or the whole folder.
- Checkin Pilot itself makes **no network requests**: no telemetry, no
  account, no cloud. Barcode decoding runs locally (WebAssembly from
  `node_modules`).
- Passport/ID details are **optional**, encrypted at rest (AES-256-GCM), only
  shown with `show --reveal`, and **never returned over MCP**. The key is a
  0600 key file or, better, `CHECKIN_PILOT_KEY` from your keychain; see
  [SECURITY.md](SECURITY.md) for the trade-off.
- The agent you use to check in (for example Claude) processes the booking
  details and airline pages it works with, under its provider's terms.

## Legal and disclaimer

- Checkin Pilot is **not affiliated with, endorsed by or connected to any
  airline**. Airline names are used only to say which websites a playbook is
  for.
- It is meant for **personal use**: your own agent, acting on your own booking,
  at your request. Respect each airline's terms of use. Some airlines restrict
  automated access to their websites (the Ryanair playbook quotes its terms);
  if you are unsure, check in yourself and use Checkin Pilot for reminders and
  the Wallet pass.
- You remain responsible for checking in on time, for your travel documents
  and for any fees. Playbooks are best-effort and may be out of date. The
  software comes with no warranty (MIT License).
- The Wallet pass is a convenience copy that carries the airline's barcode
  unchanged. It is not issued by the airline.

**Hosted version for non-technical travellers:** join the waitlist at
<https://checkin-pilot.vercel.app>.

## Repository layout

| Path | What |
|---|---|
| [`app/`](app/) | The `checkin-pilot` package: CLI, MCP server, core library, playbooks, tests, demo |
| [`skills/checkin-pilot/`](skills/checkin-pilot/) | Claude Code skill |
| `docs/research.md` | Market, airline and legal research behind the rules |
| `landing/` | Waitlist landing page (Vercel) |
| `marketing/` | Launch drafts |

Deploy note: the Vercel project `checkin-pilot` deploys `landing/` only (Root
Directory `landing/`) on every push to `master`.

## License

[MIT](LICENSE) © Checkin Pilot contributors
