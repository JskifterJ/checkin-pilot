# Checkin Pilot

Auto check-in for flights: add your booking once; we check you in the moment online check-in opens and send the boarding pass to Apple/Google Wallet.

- `docs/research.md`: competitors, feasibility, legal, marketing plan
- `landing/`: presale landing page (static + `/api/waitlist` Vercel function)
- `marketing/`: launch posts and campaign drafts

Status: pre-launch / presale (Dec 2026).

## Deploy
Vercel project `checkin-pilot` deploys on every push to `master`, with Root Directory `landing/`. Don't deploy from the repo root without that setting, or the page 404s.
