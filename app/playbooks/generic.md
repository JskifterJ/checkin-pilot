---
airline: any
codes: any airline without its own playbook
last_verified: never
status: generic rules, not airline-specific
---
# Generic check-in playbook

Use this when an airline has no playbook of its own. Every airline playbook
starts from these rules.

> **Last verified: never.** Written from public information only. Website
> layouts change often; trust what you see on the page over this file.

## Ground rules (apply to every airline)

1. **The user's own booking, the user's own login.** Check in only for a booking
   stored in Checkin Pilot, on the airline's own website or app, in the user's
   own browser session. If a login is needed and the user is not signed in,
   stop and ask them to sign in. Never create accounts, never ask the user to
   paste a password into the chat.
2. **Free only.** Never buy anything. Decline seats, bags, priority boarding,
   insurance, fast track, car hire, hotels, "flexi" upgrades and the airline's
   own paid auto check-in. If check-in cannot continue without paying, stop.
3. **Never touch a captcha.** On a captcha, "are you a robot" check, bot
   challenge, 2FA or e-mail/SMS code, or identity/face verification: stop,
   run `checkin-pilot fail <jobId> --reason "<what you saw>"` (MCP:
   `report_checkin_problem`) and tell the user. Do not try to solve, bypass or
   retry around it.
4. **Passport and ID forms.** If the airline asks for passport/ID or other
   travel-document details (APIS) that are not already saved on the booking,
   stop and hand over to the user. Do not type document data from memory and
   never guess.
5. **Do not change the booking.** No name corrections, date or flight changes,
   cancellations or added passengers.
6. **Be gentle with the site.** One session, normal human pace, no parallel
   tabs for the same booking. On an error page, wait a minute and retry at most
   twice, then hand over.
7. **Read every dialog before clicking.** Upsell dialogs often make the paid
   option the big coloured button. Look for "No thanks", "Skip", "Continue
   without", "Random seat" or "I don't need this".
8. **Respect the airline's terms of use.** This is personal use: the user's
   agent acting on the user's own booking at their request. If the user has
   not asked for automated check-in on this airline, ask first.

## Steps

1. `checkin-pilot due --json` (MCP: `get_due_checkins`): note the job id,
   booking reference (PNR), surname, passengers, flight and seat preferences.
2. Open the airline's website. Find "Check in" or "Manage booking".
3. Find the booking with the booking reference and surname (some airlines
   want the e-mail address or a signed-in account instead).
4. Select every passenger on the booking and the flight of this job only.
5. Confirm passenger details. Stop on document forms (rule 4).
6. Seats: take the free option. If free seat choice is offered, pick by the
   user's preference (window/aisle, front) among **free** seats only.
7. Decline every extra on the way (rule 2).
8. Finish check-in. Get the boarding pass for **each** passenger: prefer
   "Download PDF"; otherwise save a clear screenshot (PNG) of each barcode.
9. Record it: `checkin-pilot done <jobId> --pass <file.pdf|file.png>` (MCP:
   `record_boarding_pass`). Then `checkin-pilot wallet <jobId>` (MCP:
   `create_wallet_pass`).
10. Tell the user: flight, seats, where the PDF and .pkpass files are, and
    any warning (for example an unsigned Wallet pass).

## Stop and hand over to the user when

- captcha, bot check, 2FA, e-mail/SMS code, identity or face verification
- passport/ID/visa form with empty fields
- a payment page, or only paid seats with no free option
- "check in at the airport" / document check required (common for non-EU
  passports or some routes): tell the user exactly what the page says
- anything you do not understand, or the booking cannot be found

## After check-in

- Keep the airline's own boarding pass (PDF or app) as the primary document.
  The Wallet pass is a convenience copy with the same barcode.
