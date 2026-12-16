# Contributing to Checkin Pilot

Thanks for helping. The most useful contributions are **airline playbooks**
and **verifications** of existing ones.

## Development setup

```bash
cd app
npm install
npm run typecheck
npm test            # vitest
npm run build       # bundles dist/cli.js
npm run demo        # terminal tour with synthetic data
```

Node 22 or later. Tests must not touch the network or your real
`~/.checkin-pilot` (they use temporary `CHECKIN_PILOT_HOME` directories).

## Ground rules for every contribution

- **No real personal data** anywhere: no real booking references, names,
  e-mails, passport data, boarding passes or unredacted screenshots. Use
  synthetic fixtures (invented names, `example.org` addresses).
- **No protection bypassing.** No captcha solving, captcha services, bot
  detection evasion, fingerprint spoofing, rate-limit evasion or private
  airline APIs. When the site asks for a human, the agent stops and asks the
  user. PRs that change this will be closed.
- **No paid choices.** Playbooks never buy seats, bags or other extras.
- **Personal use.** Checkin Pilot is a user's own agent acting on the user's
  own booking. Do not add features that check in other people's bookings at
  scale or extract airline data.

## Adding an airline playbook

A playbook is a markdown file in `app/playbooks/<id>.md` that tells a
browser-capable agent how to check in on the airline's own website.

1. **Research from public sources only**: the airline's help centre and
   official pages. Do not run automated requests against the airline to write
   it. Link your sources in the PR.
2. **Copy the structure** of `app/playbooks/easyjet.md`:
   - frontmatter: `airline`, `codes`, `check_in_opens`, `check_in_closes`,
     `last_verified: never`, `status`
   - a "Last verified" notice, then **Steps**, **Stop and hand over when**,
     **Pitfalls**
   - follow the ground rules in `app/playbooks/generic.md` (own login, free
     only, never touch a captcha, stop on passport/ID forms)
3. **Mark anything you have not seen yourself** with *(unverified)*, especially
   button labels and field names.
4. **Schedule rules**: add the airline to `AirlineCode` in
   `app/src/domain/types.ts` and `AIRLINE_RULES` in
   `app/src/domain/airlines.ts` (opens/closes in hours, sources in `notes`,
   anything uncertain in `uncertain`). Add its carrier designators to
   `CARRIER_ALIASES` in `app/src/ingest/extract.ts` and the playbook aliases in
   `app/src/core/playbooks.ts`.
5. **Tests**: at least a schedule test for the new rule and a parsing test with
   a synthetic e-mail if you add e-mail support.
6. If the airline offers **free automatic check-in itself**, the playbook
   should recommend that instead (see `swiss-lufthansa.md`) and the rule should
   use `nativeAutoCheckIn: "free"`.
7. If the airline's **terms of use** restrict automated access, say so at the
   top of the playbook, quoting the clause (see `ryanair.md`).

## Verifying a playbook

After you (or your agent) checked in for **your own** booking with a playbook:

- update the steps and labels that differed,
- set `last_verified:` to the date and what you checked, e.g.
  `2027-05-13 (web, 1 adult, no bags, GVA-LGW)`,
- remove *(unverified)* only from what you actually saw,
- redact everything personal from any notes or screenshots (better: no
  screenshots).

## Pull requests

- One topic per PR; `npm run typecheck && npm test` must pass (CI runs both
  plus the demo).
- Describe what you verified and how.
- By contributing you agree that your contribution is licensed under the MIT
  License.
