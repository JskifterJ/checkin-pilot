# Launch checklist (full plan: docs/research.md §5)

## Before the first post (founder, ~30 min)
1. Buy `checkinpilot.app` (available on 2026-12-16, check Vercel Domains) and add it to the `checkin-pilot` Vercel project.
2. Set up `hello@checkinpilot.app` forwarding (e.g. Cloudflare Email Routing or ImprovMX). The page lists it for refunds and deletion requests.
3. Stripe: create Product "Checkin Pilot Founding Year", CHF 19 one-time → Payment Link → `vercel env add STRIPE_PAYMENT_LINK production` in `landing/` → redeploy. Founding signups then go straight to checkout.
4. Add an Impressum (seller name and address; required for Swiss/EU consumer sales) to `landing/privacy.html` or a new page.
5. Turn on Vercel Web Analytics for the project and use UTM links per channel (`?utm_source=linkedin` etc.).

## Week 1
- Founder post on LinkedIn and X (`marketing/launch-post.md`).
- Reddit: an airline check-in windows/fees cheat sheet (research §2) as a genuinely useful post; read each sub's self-promo rules.
- Technical spike: 20 real check-ins on your own and friends' easyJet/Wizz bookings, done by hand with the app's reminder flow, timing every step.
- Ask Travelfusion for B2B check-in API terms.

## Weeks 2–4
See research §5.4. Go/no-go on day 30: ≥100 paid pre-orders, ≥3% visitor→pre-order conversion, CAC ≤ CHF 15, ≥18/20 spike check-ins.

## Export signups
`bash scripts-export-signups.sh`
