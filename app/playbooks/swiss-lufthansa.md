---
airline: SWISS and Lufthansa
codes: LX, LH (Edelweiss WK flights with LX numbers use SWISS)
check_in_opens: 23 hours before departure
check_in_closes: not confirmed (Checkin Pilot uses 1 hour as a placeholder)
last_verified: never
status: recommendation, use the airline's own free automatic check-in
---
# SWISS and Lufthansa: use the airline's own free auto check-in

**Recommendation: do not automate these airlines. Turn on their own free
automatic check-in instead.** That is what Checkin Pilot tells the user, and
those jobs show as `native` rather than `due`.

> **Last verified: never.** Written from the airlines' public pages as summarised
> in docs/research.md §2.1. Labels marked *(unverified)* may differ.

## What the airlines offer (research.md §2.1)

- **SWISS**: automatic check-in, free. The boarding pass arrives by e-mail.
  Not available for departures from Dubrovnik, Nis, Pula, Split, Tirana or
  Toulon. If data is missing, SWISS notifies you about 16-20 hours before
  departure. Online check-in opens 23 hours before.
- **Lufthansa**: automatic check-in, free, **Schengen flights only**. Register
  via the link in the booking confirmation (automatic for some profiles). The
  boarding pass comes by SMS or e-mail about 23 hours before departure.
- Whether SWISS/Lufthansa auto check-in covers non-Schengen flights operated
  by SWISS is unverified (research.md Appendix A).

## What the agent should do

1. Tell the user the airline checks them in for free, and point them to the
   booking confirmation or **Manage booking** on swiss.com / lufthansa.com to
   check that automatic check-in is switched on *(unverified labels)*. Do not
   change booking settings yourself unless the user asks.
2. About 23 hours before departure, the boarding pass should arrive by
   e-mail/SMS. If the user gives you the PDF, record it:
   `checkin-pilot done <jobId> --pass <boarding-pass.pdf>`, then
   `checkin-pilot wallet <jobId>`.
3. If the route is excluded (see above), or the pass has not arrived by about
   16 hours before departure, the user should check in online from 23 hours
   before departure. If the user asks you to do it, follow `generic.md`:
   own login, free seats only, stop on captcha, 2FA or document forms.

## Pitfalls

- Edelweiss (WK) has no auto check-in of its own; flights sold with LX numbers
  use SWISS automatic check-in. Edelweiss opens online check-in at 23 hours per
  its own site (the Lufthansa Group page says 30 hours).
- The online check-in close time is not confirmed; do not leave it to the
  last hour.
