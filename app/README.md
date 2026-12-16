# Checkin Pilot: MVP core (`app/`)

TypeScript (Node 22) library with the core logic of Checkin Pilot: when check-in
opens, how forwarded booking e-mails become bookings, how Apple Wallet passes are
built, and how check-in jobs run. It has no web server and no database yet. It
makes **no network calls to airlines** and is not signed up to any service.

Background, airline facts and legal risks: [`../docs/research.md`](../docs/research.md).

## Run it

```bash
cd app
npm install
npx vitest run       # all tests
npx tsc --noEmit     # typecheck
```

(npm 12 may print a warning that it wants Node >= 22.22.2; it works on 22.22.1.)

## Architecture

```
forwarded e-mail ─► ingest/parseEmail ─► Booking ─► jobs/planJobs ─► JobQueue
                                                                         │ at opening time
                                                                         ▼
                        notify/Notifier ◄── adapters ◄── jobs/CheckinRunner
                        (email + push)      ├─ ManualReminderAdapter (default, all airlines)
                                            ├─ EasyJetAdapter (stub, disabled)
                                            └─ TravelfusionAdapter (interface only)
                                                     │ on success: BCBP strings
                                                     ▼
                                    wallet/bcbp + wallet/pkpass ─► .pkpass attachment
```

| Module | What it does |
|---|---|
| `src/domain/types.ts` | `Booking { airline, pnr, lastName, passengers, flights[{ flightNo, from, to, departureLocal, departureTz }] }`, `CheckInPrefs` |
| `src/domain/airlines.ts` | Check-in rules for easyJet, Wizz Air, Ryanair, SWISS, Lufthansa, Edelweiss (opens/closes offsets, paid-seat windows, native auto check-in, uncertainty flags) |
| `src/domain/schedule.ts` | `computeCheckinSchedule()`: exact UTC open/close instants and reminder times (open, 24h nudge, last call 2h before close, final call 30 min before close). Uses luxon and IANA zones. Rejects local times that do not exist (DST gaps) instead of shifting them |
| `src/ingest/` | `parseBookingEmail()` for `.eml` (MIME, quoted-printable, HTML-only) or pasted text. easyJet and Wizz Air settings plus a generic fallback: labelled 6-char PNR, IATA flight numbers that count only if a route and a date follow, European date formats, `Mr First Last` / `LAST/FIRST MR` names. It never guesses: an unknown airport zone or a missing PNR gives `ok: false` with a `missing` list |
| `src/wallet/bcbp.ts` | IATA BCBP (Res. 792) encoder/decoder for the mandatory fields. Multi-leg. Keeps conditional and security data raw, so a round trip is byte-identical |
| `src/wallet/pkpass.ts` | `buildBoardingPassJson()` (boardingPass, `PKTransitTypeAir`, PDF417 barcode with the BCBP byte for byte, neutral branding, "not issued by the airline" back field), `generatePkpass()` via `passkit-generator`, and `buildUnsignedPkpass()` |
| `src/wallet/config.ts` | Signing config from env. If nothing is set you get the dev config. If only some values are set it throws |
| `src/adapters/` | `AirlineAdapter.checkIn(booking, prefs, ctx) -> { status, bcbp[], seats, error }`. Contains `ManualReminderAdapter`, `EasyJetAdapter` (stub) and the Travelfusion design |
| `src/jobs/` | `planJobs()`, `JobQueue` port, `InMemoryJobQueue` (manual clock), `CheckinRunner` (dispatch, retry, fallback to reminder, cancel reminders on success). Hosting decision: [`docs/job-runner.md`](docs/job-runner.md) (QStash + Postgres + Vercel Cron sweeper) |
| `src/notify/` | `EmailTransport` / `PushTransport` interfaces (Resend config shape), `ConsoleTransport` dev transports, `Notifier` with dedupe |

## What is real and what is stubbed

| Real and tested | Stubbed or design only |
|---|---|
| Check-in window maths, timezone/DST-correct | Postgres storage, HTTP API, UI |
| Airline rules table (values from research.md, uncertain ones flagged) | `EasyJetAdapter`: returns `notSupported / TOS_NOT_CLEARED`, makes no requests |
| E-mail parsing for easyJet, Wizz Air and the generic fallback (synthetic fixtures) | `TravelfusionAdapter`: types and interfaces only |
| BCBP encode/decode | Resend email and Web Push transports: interfaces only, console transport in use |
| `.pkpass` build and PKCS#7 signing with throw-away self-signed certs (iOS will reject these) | Real Apple signing: code path exists, but there is no certificate yet |
| Reminder flow end to end (in-memory queue → adapter → notifier) | QStash publisher, `/api/jobs/run`, cron sweeper |
| | Getting a BCBP without automation (for example, decoding a barcode from a boarding pass the user forwards) is not built |

### Values to verify (flagged in code)

- SWISS and Lufthansa: research.md does not give an online check-in close time, so 1h is a placeholder (`uncertain: ["closes"]`).
- Edelweiss: opens at 23h per its own site but 30h per the Lufthansa Group page. The code uses 23h, the later and safer value.
- Wizz Air's own auto check-in reportedly runs about 50h out. This is unverified and not used.
- The `checkInUrl` values for easyJet, Wizz and Ryanair are generic guesses. Check them before any user sees them.
- easyJet booking references: the parser accepts 6 or 7 characters. Confirm with real redacted e-mails during the spike.
- `src/ingest/airports.ts` is a hand-made table of 127 airports. Replace it with a full dataset before launch.

## Apple Wallet setup (what the founder must create)

1. **Join the Apple Developer Program** (USD 99/year). Enrolling as an organisation requires a D-U-N-S number and takes longer. Enrolling as an individual is faster, but your personal name then appears as the seller.
2. In **Certificates, Identifiers & Profiles → Identifiers → +**, choose **Pass Type IDs**. Description: "Checkin Pilot Boarding Pass". Identifier: for example `pass.app.checkinpilot.boarding` (reverse domain of the domain you own).
3. Create a key and CSR on your machine. Keep `pass.key` secret:
   ```bash
   openssl req -new -newkey rsa:2048 -nodes -keyout pass.key -out pass.csr -subj "/CN=Checkin Pilot Pass Type ID"
   ```
4. Open the Pass Type ID, choose **Create Certificate**, upload `pass.csr`, and download `pass.cer`.
5. Convert it, and optionally encrypt the key:
   ```bash
   openssl x509 -inform der -in pass.cer -out signerCert.pem
   openssl rsa -aes256 -in pass.key -out signerKey.pem      # asks for a passphrase
   ```
6. Download Apple's **WWDR intermediate certificate (G4)** from https://www.apple.com/certificateauthority/ and convert it: `openssl x509 -inform der -in AppleWWDRCAG4.cer -out wwdr.pem`.
7. Note your **Team ID** (Membership details).
8. Set these in `.env` locally, or in Vercel env vars (for Vercel, use the `*_PEM` variants holding the PEM text):
   ```
   PASS_TYPE_IDENTIFIER=pass.app.checkinpilot.boarding
   APPLE_TEAM_ID=ABCDE12345
   PASS_SIGNER_CERT_PATH=certs/signerCert.pem
   PASS_SIGNER_KEY_PATH=certs/signerKey.pem
   PASS_SIGNER_KEY_PASSPHRASE=...
   APPLE_WWDR_CERT_PATH=certs/wwdr.pem
   ```
   `certs/` is git-ignored. Never commit keys.
9. Supply artwork: `icon.png` (29 px) at @2x and @3x, and optionally `logo.png`. The code currently uses solid-colour placeholders (`defaultImages()`). Do not use airline logos (research.md §3.4).

`passTypeIdentifier` and `teamIdentifier` in `pass.json` must match the certificate. Passes already issued stay valid after the certificate expires, but they can no longer be updated.

## What the founder must provide, in priority order

1. **Legal opinion on airline terms of use** (Swiss/Irish IT lawyer, about one hour; research.md §3.2). This gates all automation. Until then every airline uses the reminder flow, and `EasyJetAdapter` stays a stub. Also the go-ahead to request **Travelfusion** terms, the alternative to writing our own adapters.
2. **Domain** for the product. Needed for e-mail sending (SPF/DKIM), the Pass Type ID name, and the inbound address for forwarded bookings.
3. **Resend API key** with that domain verified. Without it no alert reaches a user. The interface is ready (`ResendTransportConfig`).
4. **Stripe account** (pre-orders, refunds, the fee guarantee), unless the presale already set one up.
5. **Apple Developer account + Pass Type ID certificate** (steps above). Wallet passes matter only once we have BCBPs, which means after automation or barcode import, so this can follow items 1-3.
6. Hosting accounts to build the job runner: Postgres (e.g. Neon/Supabase) and Upstash QStash; see `docs/job-runner.md`.
7. Later: real redacted booking e-mails from the founder's own trips, to replace the synthetic fixtures, and a Google Wallet issuer account. Whether Google accepts non-airline flight passes is unverified.

## Tests

The tests live in `test/`. Fixtures in `test/fixtures/emails/` are synthetic: invented names and PNRs (TST…/FAK…) and `example.org` addresses. The runner tests replace `fetch` with a stub that fails if called, to prove the easyJet stub makes no network calls.
