---
airline: Vueling
codes: VY; printed as VLG
check_in_opens: depends on fare (Basic 24 hours; Fly/Fly Grande right after booking; Club 7 days)
check_in_closes: about 50 minutes before departure (official, with exceptions)
last_verified: never
status: unverified, written from public pages
---
# Vueling check-in playbook

When online check-in opens depends on the fare: **Basic** 24 hours before
departure (15 days with a paid seat), **Fly / Fly Grande** right after booking,
**Club** 7 days. It closes about **50 minutes** before departure, with
exceptions (Vueling agency page, docs/research.md §2.1). Checkin Pilot
schedules the job at 24 hours, when every fare is open.

> **Last verified: never.** Written from public information, not tested on a
> live booking. Labels marked *(unverified)* may differ. Follow the ground
> rules in `generic.md`: free only, never touch a captcha, stop on document forms.

## Steps

1. Go to vueling.com and open **Check-in** or **Manage your booking**
   *(unverified labels)*. Vueling typically asks for the booking code plus the
   e-mail address or surname *(unverified)*.
2. Pick this job's flight and select **all passengers**.
3. **Passenger documents.** If passport/ID fields are empty, **stop** and hand
   over.
4. **Seats.** Basic fares get a free allocated seat. Decline seat purchase
   ("No thanks" / "Continue without seat" *(unverified labels)*). If the fare
   includes free seat choice (higher fares), pick by the user's preference.
5. **Extras.** Decline bags, priority, insurance and all other offers.
6. Confirm check-in.
7. **Boarding pass.** Download the PDF for every passenger *(unverified
   label)*.
8. `checkin-pilot done <jobId> --pass <boarding-pass.pdf>` then
   `checkin-pilot wallet <jobId>`.

## Stop and hand over when

- a captcha, bot check or verification code appears
- document fields are empty, or the page requires a document check at the
  airport
- only paid options are shown

## Pitfalls

- Flights sold by Vueling but operated by another airline (codeshares with
  Iberia or others) may have to be checked in on the operating airline's
  site *(unverified)*. If the flight number on the page is not VY, stop and
  tell the user.
- The 50-minute close time is short compared with other airlines; still aim
  to check in as soon as the job is due.
