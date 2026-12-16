# Launch posts v2: open source (drafts, nothing posted)

Facts to confirm before posting are in **[brackets]**. Links assume the repo is public.
- Repo: https://github.com/JskifterJ/checkin-pilot
- Site: https://checkin-pilot.vercel.app
- Free calculator: https://checkin-pilot.vercel.app/check-in-times/

Order: LinkedIn + X on day 1 (morning) → r/ClaudeAI + Show HN on day 2 → r/travel (calculator only) on day 3. Reply to every comment in the first 2 hours.

---

## 1. LinkedIn (personal account)

I missed my flight to Copenhagen [today].

Not because I was late to the airport. I couldn't finish online check-in on my phone, and easyJet's desk closes 50 minutes before departure. Valid ticket, phone in hand, plane on the stand. New ticket: [CHF 141].

It's 2026. Your AI agent can book a restaurant, but nobody checks you in for a flight you've already paid for.

So I spent the evening building the fix, and tonight it ran on my real booking for tomorrow:

→ it read the easyJet confirmation email (in French)
→ knew check-in had opened, and when it closes
→ my agent opened the booking on easyJet's own site, without my password
→ pulled the boarding pass and turned it into a Wallet pass

It's called Checkin Pilot, and it's open source. It runs on your own machine with your own AI agent (Claude Code or any agent that speaks MCP), so your booking and passport data never leave your laptop. No subscription, no upsells: it always picks free seats and declines every paid extra.

Code + 60-second demo: https://github.com/JskifterJ/checkin-pilot

Not technical? A hosted version is coming; join the list at https://checkin-pilot.vercel.app

Which airline should it learn next? 👇

---

## 2. X / Threads (thread)

1/ Missed my easyJet flight [today]: couldn't finish check-in on my phone, desk closed 50 min before departure. New ticket [CHF 141].

So I built an agent that checks you in the second check-in opens. Open source. Ran it on my real booking tonight 🧵

2/ How it works: forward the booking email → it schedules check-in → when the window opens your own AI agent (Claude Code/MCP) follows a step-by-step playbook on the airline's site → boarding pass → Apple Wallet.

3/ Local-first: your booking and passport data stay on your machine. Free seats only, every paid extra declined. It stops and asks you at any captcha.

4/ What the real run taught me: easyJet's boarding-pass PDF draws the barcode as vectors and the download link expires after 15 seconds. Both now handled.

5/ Code + demo: https://github.com/JskifterJ/checkin-pilot
Free check-in times & fees calculator: https://checkin-pilot.vercel.app/check-in-times/

---

## 3. Show HN

**Title:** Show HN: Checkin Pilot – your own agent checks you in for flights the moment check-in opens

**Text:**
I missed a flight because I couldn't finish online check-in and the desk had closed, so I built this.

Checkin Pilot is a local CLI + MCP server + Claude Code skill. It parses booking confirmation emails (EN/FR/DE/IT), knows each airline's check-in window, and when it opens it wakes your agent with a per-airline markdown "playbook" for the airline's own website. The agent checks in with your details, downloads the boarding pass, and the tool decodes the IATA BCBP barcode (offline, zxing-wasm, renders vector PDFs locally) and builds an Apple Wallet pass.

Design choices: agent-driven playbooks instead of hard-coded scrapers (airline sites change weekly), everything local (passport fields encrypted at rest, no server), free seats only, stop on captcha/2FA, never bypass anything.

Status: easyJet ran end to end on a real booking yesterday except the check-in click itself (it was already checked in). Wizz/Ryanair/Vueling playbooks are written from public info and unverified. Wallet passes need your own Apple Pass Type ID cert to open on iPhone.

Ryanair's terms restrict automated access; the playbook says so and it's personal use at your own risk. Feedback on the playbook format is very welcome.

https://github.com/JskifterJ/checkin-pilot

---

## 4. r/ClaudeAI (check the self-promo rules first)

**Title:** I built an MCP server + skill so Claude checks me in for flights the moment check-in opens (open source)

**Body:** Missed a flight because of check-in, so I built this. Claude Code gets 8 MCP tools (add booking from email, get due check-ins, get airline playbook, record boarding pass, create Wallet pass...) and a skill that runs the loop with its browser tool. A cron line wakes it when the window opens. Tested on a real easyJet booking; the parts that broke (French emails, vector barcodes in the PDF, 15-second download links) are fixed. Repo + 60s demo: https://github.com/JskifterJ/checkin-pilot. Would love playbook contributions for other airlines.

---

## 5. r/travel (the calculator only, no product pitch in the post)

**Title:** I made a free calculator for European airline check-in windows and airport check-in fees

**Body:** After missing a flight because the desk closed 50 minutes before departure, I collected the online check-in windows, closing times and airport fees for 14 European airlines (with sources) into one page. Enter your airline and departure time and it shows when online check-in opens and closes, plus a calendar reminder file (nothing leaves your browser). https://checkin-pilot.vercel.app/check-in-times/ Corrections welcome; rules change.
