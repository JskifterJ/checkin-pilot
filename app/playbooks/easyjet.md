---
airline: easyJet
codes: U2, DS (easyJet Switzerland), EC (easyJet Europe); printed as EZY, EZS, EJU
check_in_opens: 30 days before departure
check_in_closes: 2 hours before departure
last_verified: 2026-12-16 (booking lookup + boarding pass, easyjet.com/fr, one real booking; the check-in step itself not yet seen live)
status: partly verified
---
# easyJet check-in playbook

Online check-in opens **30 days** before departure and closes **2 hours**
before (easyJet help centre, cited in docs/research.md §2.1). easyJet has no
auto check-in of its own.

> **Partly verified on 2026-12-16** (see "Verified live" below). Otherwise: The flow below comes from public information and
> has not been tested on a live booking. Steps marked *(unverified)* may differ
> on the live site. Trust the page over this file and follow the ground rules
> in `generic.md`: free only, never touch a captcha, stop on document forms.

## Before you start

- From `checkin-pilot due`: job id, booking reference, lead surname,
  passengers, seat preference.
- easyJet usually needs the user's easyJet account or the booking reference
  plus details of the lead passenger to open a booking *(unverified)*.
- Only this job's flight. If the return flight is also open, it is a separate
  job: check it in afterwards and record it under its own job id.

## Verified live (2026-12-16, easyjet.com/fr, booking already checked in)

- **No account or password needed.** Opening
  `https://www.easyjet.com/<lang>/secure/MyEasyJet.mvc/ViewBooking?bookingReference=<PNR>`
  shows a "Trouver la réservation ou Se connecter" box. Its first tab,
  **Trouver la réservation** (Find booking), takes **surname + booking
  reference** and a checkbox confirming you may manage the booking. Never use
  the "Se connecter" (sign in) tab: that needs the user's password.
- A cookie banner appears first: choose **Tout rejeter** / *Reject all*.
- No captcha appeared.
- The booking page shows each flight with a status (**Enregistré** = checked
  in) and two buttons: **Imprimer la ou les carte(s) d'embarquement** (print)
  and **Télécharger les cartes d'embarquement/Ajouter à Wallet** (download /
  add to Wallet: easyJet has its own Wallet pass).
- **Print** opens a dialog to pick flights and passengers; its **Imprimer**
  link opens the PDF in a new tab from a signed URL that **expires after 15
  seconds**. Fetch it right away. Chrome's PDF viewer can't be screenshotted
  by a browser agent; save the file instead.
- The PDF draws the **PDF417 as vector graphics** (the only embedded image
  barcode is not BCBP). `checkin-pilot done` renders the pages locally
  (pdftoppm/mutool/gs) and finds it.
- Booking reference was 7 characters (e.g. `KDXXXXX`); flight printed as
  `EZS1539` (easyJet Switzerland, IATA `DS`).

## Steps

1. Go to easyjet.com and open **Check in** or **Manage bookings**
   *(unverified labels)*. If a sign-in is needed and the user is not signed
   in, stop and ask them to sign in.
2. Open the booking (booking reference + surname / e-mail, or from the
   account's list of bookings).
3. Start check-in for this flight and select **all passengers**.
4. **Passenger and travel-document details.** easyJet asks for passport/ID
   details (API) for international flights *(unverified for every route)*.
   If they are already saved on the booking, check they are shown and continue.
   If any field is empty: **stop** and hand over (`checkin-pilot fail <jobId>
   --reason "easyJet asks for passport details"`).
5. **Seats.** Passengers without a bought seat get one allocated free at
   check-in. Decline seat purchase: look for "No thanks", "Skip" or "Continue
   without choosing" *(unverified labels)*. The user's window/aisle/front
   preference only applies if a free choice is offered, which is rare.
6. **Extras.** Decline bags, Speedy Boarding, insurance, car hire, hotels,
   easyJet Plus and anything else with a price.
7. Confirm check-in.
8. **Boarding pass.** Choose **View / Download / Print boarding pass**
   *(unverified label)* and save the PDF. If the PDF holds all passengers,
   one file is enough.
9. `checkin-pilot done <jobId> --pass <boarding-pass.pdf>` then
   `checkin-pilot wallet <jobId>`.

## Stop and hand over when

- a captcha, bot check or e-mail/SMS code appears
- passport/ID fields are empty, or a visa/document check is required
- the page says check-in must happen at the airport
- only paid options are offered to continue

## Pitfalls

- Booking references on easyJet confirmations have been seen as 6 or 7
  characters (unverified); use exactly what is stored.
- Airport check-in cost is unclear (one source says free at the desk, a 2022
  chart lists GBP 55; research.md §2.1). Do not tell the user it is free.
- If the barcode in the PDF is drawn as vector graphics and `done` cannot
  find it, take a PNG screenshot of the barcode and pass that instead.
