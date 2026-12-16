# Security policy

## Reporting a vulnerability

Please report security problems privately, not in a public issue: use
GitHub's **"Report a vulnerability"** button on the repository's Security tab
(private vulnerability reporting). Include steps to reproduce and the version
or commit. We aim to acknowledge reports within a week.

Never include real booking references, passport data or boarding passes in a
report; use synthetic data.

## What Checkin Pilot protects, and how

Checkin Pilot is a local tool. Its own code makes no network requests: no
telemetry, no cloud sync, and the barcode decoder loads its WebAssembly from
`node_modules`, not from a CDN.

| Data | Where | Protection |
|---|---|---|
| Bookings (PNR, names, flights), job status, boarding-pass barcodes | `~/.checkin-pilot/store.json` | File mode 0600, directory 0700. Not encrypted (it is what any booking e-mail in your mailbox already contains). |
| Passport/ID fields (optional) | inside `store.json`, per booking | AES-256-GCM, bound to the booking id. Key from `CHECKIN_PILOT_KEY` or `~/.checkin-pilot/key` (0600; refused if group/other-readable). |
| Wallet passes | `~/.checkin-pilot/passes/*.pkpass` | File mode 0600. Deleted with `checkin-pilot remove`. |
| Apple signing key (optional) | wherever you point `PASS_SIGNER_KEY_PATH` | Yours to protect; never commit it. |

**Key-file trade-off.** A key file next to the data protects against
`store.json` leaking on its own (a backup, a sync folder, a pasted file) but
not against someone who can read your whole home directory. To close that gap,
keep the key in your OS keychain or password manager and pass it in with
`CHECKIN_PILOT_KEY` (32 bytes, base64; `openssl rand -base64 32`).

## Things to know

- **The MCP server trusts its client.** Anything that can talk to
  `checkin-pilot mcp` can read your bookings (not passport data, which no MCP
  tool returns). It only speaks stdio and opens no network port. Only connect
  it to agents you trust.
- **Your agent sees what it works with.** When an AI agent checks you in, the
  booking details and the airline pages it reads are processed by that agent
  and its model provider, under their terms. Checkin Pilot does not send them
  anywhere itself.
- **Unsigned Wallet passes** are not a security feature; they are a convenience
  copy of the airline's barcode. Keep the airline's own boarding pass.
- The scheduled job (`schedule install`) runs `checkin-pilot tick` as your
  user; with `--agent` it also launches the agent command you configure.
  Review the printed entry before installing it with `--yes`.
