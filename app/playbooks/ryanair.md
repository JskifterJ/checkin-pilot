---
airline: Ryanair
codes: FR (also RK Ryanair UK); printed as RYR
check_in_opens: 24 hours before departure (60 days with a paid seat)
check_in_closes: 2 hours before departure
last_verified: never
status: unverified, written from public help pages; read the terms note first
---
# Ryanair check-in playbook

Free online check-in with a random seat opens **24 hours** before departure,
or **60 days** before with a paid seat, and closes **2 hours** before. Missing
it costs **EUR/GBP 55 per passenger** at the airport (EUR 30 from Spain, EUR 40
from Austria) (docs/research.md §2.1-2.2).

## Read this first: Ryanair's terms on automated access

- Ryanair's website terms of use forbid "use of any automated system or
  software, whether operated by a third party or otherwise, to extract any data
  from this website for commercial purposes" (research.md §3.2).
- Ryanair has sued screen-scrapers and won injunctions (Flightbox, Ireland),
  and uses identity verification against bookings it thinks came from third
  parties (research.md §2.2, §3.2).
- Checkin Pilot is a personal tool: **your** agent, on **your own** booking,
  at **your** request, checking in only. That is a different position from a
  commercial scraper, but it may still conflict with Ryanair's terms, and
  Ryanair may block the session or ask for verification. This is not legal
  advice. **You act at your own risk.**
- The low-risk alternative: let Checkin Pilot remind you (`checkin-pilot
  remind`, or `schedule install`) and check in yourself in the Ryanair app.
- An agent must not run this playbook unless the user has explicitly asked for
  automated check-in on Ryanair.

> **Last verified: never.** Written from public information, not tested on a
> live booking. Labels marked *(unverified)* may differ. Follow the ground
> rules in `generic.md`.

## Steps

1. Go to ryanair.com and sign in with the user's myRyanair account. Managing
   a booking appears to require a myRyanair login *(unverified)*. If the user
   is not signed in, stop and ask them to sign in.
2. Open **My bookings** / **Check-in** *(unverified labels)* and pick this
   job's flight.
3. Select **all passengers**.
4. **Travel documents.** Ryanair asks for passport/ID details on most
   international routes *(unverified)*. If not already saved: **stop** and
   hand over.
5. **Seats.** Choose the free random seat. Ryanair usually shows a "Are you
   sure?" dialog where the paid seat is the prominent button; pick the option
   for a random/free seat *(unverified labels)*.
6. **Extras.** Decline priority, bags, Fast Track, insurance, car hire and
   everything else.
7. Confirm check-in.
8. **Boarding pass.** Ryanair has used **digital-only boarding passes** since
   12 Nov 2025: the official one lives in the Ryanair app. Screenshots are
   "acceptable at most airports" per Ryanair's help centre; Morocco is an
   exception with free paper passes (research.md §2.2). If the website shows
   the boarding pass with its barcode, save a clear PNG screenshot of each
   barcode; if a PDF is offered, save that.
9. `checkin-pilot done <jobId> --pass <boarding-pass.png>` then
   `checkin-pilot wallet <jobId>`.
10. Tell the user to also open the boarding pass in the **Ryanair app**, which
    Ryanair names as the official channel.

## Stop and hand over when

- **Verification** (Express face match or Standard verification) is requested
- a captcha, bot check or code appears
- document fields are empty
- the session is blocked or logged out unexpectedly: do not retry repeatedly

## Pitfalls

- Airport desks close 40 minutes before departure (a 60-minute claim from
  Nov 2026 is unverified). Online check-in closes 2 hours before.
- An Austrian Supreme Court ruling (June 2026) held the check-in fee
  unlawful in Austria; whether practice changed elsewhere is unconfirmed.
