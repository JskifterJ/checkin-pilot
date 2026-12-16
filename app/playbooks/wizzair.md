---
airline: Wizz Air
codes: W6 (also W4 Wizz Air Malta, W9 Wizz Air UK); printed as WZZ
check_in_opens: 24 hours before departure (30 days with a paid seat)
check_in_closes: 3 hours before departure
last_verified: never
status: unverified, written from public help pages
---
# Wizz Air check-in playbook

Free online check-in with a random seat opens **24 hours** before departure,
or **30 days** before if a seat was bought, and closes **3 hours** before
(Wizz help centre, docs/research.md §2.1). Airport check-in costs about
EUR 30-50 per passenger, so do not miss the 3-hour cut-off.

> **Last verified: never.** Written from public information, not tested on a
> live booking. Labels marked *(unverified)* may differ. Follow the ground
> rules in `generic.md`: free only, never touch a captcha, stop on document forms.

Note: Wizz sells its own **Auto Check-in** add-on (from about EUR 1.50 per
passenger per flight; research.md §2.1). Never buy it during check-in; the
user can choose it themselves at booking time if they prefer.

## Steps

1. Go to wizzair.com and open **Check-in & Bookings** *(unverified label)*.
   Wizz typically wants the confirmation code plus the e-mail address or
   surname, or a signed-in WIZZ account *(unverified)*. If a sign-in is
   needed and the user is not signed in, stop and ask them.
2. Open the booking and choose online check-in for this job's flight.
3. Select **all passengers**.
4. **Travel documents.** Wizz asks for document details (passport/ID number,
   expiry, nationality) during check-in *(unverified for every route)*. If
   they are not already saved: **stop** and hand over.
5. **Seats.** Wizz pushes seat selection hard. Choose the free random seat:
   look for "No, thanks", "I don't need a seat" or "Random seat"
   *(unverified labels)*; a confirmation dialog may follow, and the paid
   option is usually the highlighted one.
6. **Extras.** Decline Wizz Priority, bags, Flexible Travel Partner,
   insurance, Wizz Discount Club, Auto Check-in and all other offers.
7. Confirm check-in.
8. **Boarding pass.** Download the boarding pass as PDF for every passenger
   *(unverified label)*.
9. `checkin-pilot done <jobId> --pass <boarding-pass.pdf>` then
   `checkin-pilot wallet <jobId>`.

## Stop and hand over when

- a captcha, bot check or verification code appears
- document fields are empty
- the page says a **document check at the airport** is required (common for
  non-EU passports or some routes): tell the user to go to the desk early
- only paid options are shown

## Pitfalls

- 24h opening applies to free check-in. If the user did buy a seat, the
  booking should have been added with `--paid-seat`, and check-in opens 30
  days out.
- Wizz's own Auto Check-in reportedly runs about 50h before departure
  (AirHelp, unverified). If the user bought it, the booking may already be
  checked in: download the boarding pass instead.
