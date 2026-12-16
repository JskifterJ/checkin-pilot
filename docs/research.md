# Auto check-in service: market research and go/no-go report

Prepared 2026-12-16. Desk research only: nobody was contacted, nothing was signed up for or posted. Figures marked **(est.)** are my own estimates. Everything else is cited. Where sources disagree, both versions are given.

---

## 0. Executive summary

**Verdict: viable only as a small, honest niche product aimed at low-cost carriers (LCCs). It does not work as a general "every airline" consumer app. Run the presale test, but don't build a multi-airline scraper first.**

- **The pain is real but concentrated.** Ryanair charges €/£55 per passenger to check in at the airport (€30 from Spain, €40 from Austria), and online check-in closes 2 hours before departure. Wizz Air also charges at the desk, roughly €30–50. Full-service carriers usually check you in at the desk for free.
- **The founder's own pain case is already partly solved.** SWISS and the Lufthansa Group check passengers in automatically and free on Schengen flights. Wizz sells its own Auto Check-in from about €1.50 per flight. eDreams/Opodo and Kiwi auto check-in their own bookings. The open gap is people who book direct with LCCs, especially Ryanair and easyJet.
- **The search channel is poisoned.** At least four look-alike "automatic check-in" sites (My Trip Online, Trip Sorted, My Pro Travel, Travibly) charge a €0.79–1 "trial" that turns into a £/€49–79 quarterly subscription. They have hundreds of complaints. Any newcomer buying the same keywords starts out looking like them, so **honesty has to be the product**.
- **The biggest risk is Ryanair.** Its terms ban automated commercial use of its website. It won a permanent injunction against the screen-scraper Flightbox in Ireland, and the CJEU (*Ryanair v PR Aviation*) confirmed such terms can be enforced by contract. It also runs identity checks on bookings it thinks came from third parties. On the other side, Ryanair's own conduct against OTAs drew a €256m Italian antitrust fine (Dec 2025), and its US scraping case against Booking.com collapsed on damages and then settled.
- **Wedge:** direct-booked Ryanair, easyJet and Wizz trips by Swiss and German-speaking leisure flyers who fly from Basel-Mulhouse, Geneva, Memmingen and similar airports. Launch Ryanair only after a technical and legal spike. Do not build for SWISS/Lufthansa Group; send those users to the airline's free feature.
- **Pricing for the presale:** a CHF/€19 "Founding year" covering unlimited flights. It is a one-time payment, does not auto-renew and is refundable until launch. It comes with a **fee guarantee**: if we fail to check you in, we reimburse the airport check-in fee, capped at €55. A single-trip option at CHF/€3.90 per flight (one way, all passengers on the booking) sets the price anchor.
- **Go/no-go after 30 days:** at least 100 paid, refundable pre-orders, at least 3% conversion from visitor to pre-order, blended CAC under CHF 15, and at least 60% of pre-orders citing an LCC. Separately, the technical spike must achieve at least 18 of 20 successful real check-ins across the wedge airlines without blocks or verification triggers.

---

## 1. Competitors and adjacent players (status December 2026)

### 1.1 Doing (roughly) this exact job

| Player | Status 2026 | What it does | Price | Notes |
|---|---|---|---|---|
| **App in the Air** | **Dead.** Closed 19 Sep 2024 | Trip tracker. Auto check-in was in the paid plan | was ~US$30/yr | Shows that auto check-in alone did not keep a venture-backed app alive. [AlternativeTo](https://alternativeto.net/news/2024/9/app-in-the-air-to-shut-down-on-september-19-2024-users-advised-to-export-their-data-now), [techfortravel](https://techfortravel.co.uk/app-news-app-in-the-air-shuts-down-almost-immediatley) |
| **AirlineCheckins.com** (Lufthansa Innovation Hub, 2016–) | **Apparently dead.** The domain shows a maintenance page in Indonesian | Auto check-in for 100–200+ airlines | Free, later €4.99 per 3 months | The closest historical analogue: a well-funded airline group could not make it a standalone business. [PhocusWire](https://www.phocuswire.com/Lufthansa-creates-AirlineCheckins-for-universal-passenger-check-in), [FTE 2018](https://www.futuretravelexperience.com/2018/08/lufthansa-innovation-hub-airlinecheckins-app-inflight-wifi/), [Business Traveller](https://www.businesstraveller.com/news/automatisch-zum-wunschsitzplatz-im-flugzeug-bei-100-airlines/) |
| **My Trip Online / Trip Sorted / My Pro Travel / Travibly** | **Alive, aggressive** | "Concierge" auto check-in on a 24h window, "200+ airlines" | €/£0.79 trial, then **£/€49–79 per quarter** | Operator of My Trip Online: Eudialyte Limited, Nicosia, Cyprus. Many complaints of surprise €79 charges. [site](https://checkin.my-trip-online.com/en), [Trustpilot Trip Sorted](https://ca.trustpilot.com/review/www.trip-sorted.com?page=5), [Sikayetvar](https://www.sikayetvar.com/en/my-trip-online-us/mytrip-online-charged-79-without-consent-after-1-check-in-fee), [OCU complaint](https://www.ocu.org/reclamar/empresas/my-trip-online/86edfd6dbf3a78c584), [Travibly Trustpilot](https://trustpilot.com/review/travibly.com), [My Pro Travel Trustpilot](https://ca.trustpilot.com/review/my-pro-travel.com) |
| **eDreams / Opodo** (OTA) | Alive | Auto check-in in the app for bookings made with them, once the window opens | Add-on at booking or part of Prime (Prime ~£59.99/yr UK) | Only covers their own bookings. [Opodo](https://www.opodo.co.uk/our-brand/news/opodo-booking-check-in-how-it-works-online/), [eDreams](https://www.edreams.com/our-brand/news/how-to-check-in-online-edreams/) |
| **Kiwi.com** (OTA) | Alive | Checks in its own bookings (incl. Ryanair) and **reimburses the €55 desk fee if it fails** | Bundled | The model for our guarantee. In 2021 Ryanair threatened to refuse Kiwi-branded passes. [Kiwi help](https://www.kiwi.com/help/search/article/306), [TheJournal](https://jrnl.ie/5525755) |
| **Travelfusion tfOnlineCheckin** (B2B) | Alive | API: automated check-in for flights booked anywhere. Returns APIS requirements and IATA-compliant boarding passes. Notifies success or failure | On request | **The most important feasibility shortcut.** We could be a customer instead of writing scrapers. [Travelfusion](https://corporate.travelfusion.com/products-services/tf-onlinecheckin), [API spec](https://xmldocs.travelfusion.com/travelfusion-direct-connect-xml-api/guidelines/tf-online-checkin-api-specification) |
| **Payhawk Travel AI agent** (B2B spend mgmt) | Beta | Automatic flight check-in for corporate travellers | Certain plans | Shows corporate travel tools are adding this. [Payhawk](https://payhawk.com/help/overview-of-automatic-flight-check-in) |
| **Checkin.com** (formerly the AirlineCheckins B2B arm) | Alive as identity/onboarding vendor | Sells automated check-in and verification flows **to airlines** | B2B | Not a consumer competitor. [checkin.com](https://checkin.com/industy-airline), [Computerwoche](https://www.computerwoche.de/article/2776435/checkin-leichtgemacht.html) |
| **Open-source bots** | Hobby | e.g. `auto-southwest-check-in` (Python/Docker), Ryanair gists | Free | Little reason left to use the Southwest bot (see §2.4). [GitHub](https://de.github.com/jdholtz/auto-southwest-check-in), [Ryanair gist](https://gist.github.com/matthlavacka/89b5eb58e4b2c1f828aed8222d8dec80) |

No Telegram bot or Chrome extension doing European auto check-in showed up in searches. That doesn't prove none exists; at most they are obscure.

### 1.2 Adjacent players (reminders and wallets, no auto check-in)

| Player | Relevance | Price |
|---|---|---|
| **TripIt Pro** | Check-in **reminders**, gate alerts, email import | US$49/yr, 30-day trial. [TripIt](https://www.tripit.com/uhp/pricing), [help](https://help.tripit.com/en/support/solutions/articles/103000063396-tripit-or-tripit-pro-) |
| **Flighty** | Best-in-class flight tracking, email import, Live Activities. No auto check-in found | Sources conflict: ~US$59.99/yr or $299 lifetime, or $8.99/mo / $69.99/yr. [Flighty help](https://flighty.com/help/why-subscribe), [MacStories](https://www.macstories.net/reviews/flighty-a-pro-level-ios-app-for-frequent-travelers/), [recurdash](https://recurdash.com/subscription-pricing/flighty) |
| **Tripsy** | Itinerary from forwarded emails. No auto check-in found | [App Store story](https://apps.apple.com/us/story/id1501245244) |
| **KAYAK Trips** | Forwarded-email itineraries, flight alerts. Older blog mentions check-in reminders | Free. [KAYAK](https://www.kayak.com/c/help/account-trips/what-is-kayak-trips.62108.faq), [blog](https://www.kayak.com/news/8-ways-travel-stress-free-kayak-trips) |
| **Hopper, AirHelp** | No auto check-in product found. AirHelp publishes airline check-in guides (useful SEO competitor) | [AirHelp Ryanair guide](https://www.airhelp.com/en-int/airlines/ryanair/online-check-in/) |
| **Wallet converters** (Walletsmith, NeatPass, Scan Boarding Pass, getpassbook) | Turn a PDF or image boarding pass into an Apple Wallet pass. Shows people want Wallet passes and that re-encoded passes are used in practice | Free to $4.99. [Walletsmith](https://apps.apple.com/app/id1589618453), [NeatPass](https://apps.apple.com/app/id6756032474), [Scan Boarding Pass](https://apps.apple.com/app/id1166018608) |

**Takeaways.**
1. Two serious players (App in the Air, AirlineCheckins) shut down. Stand-alone auto check-in is a feature, not a company, **unless** it is tied to a costly failure (the €55 fee) and a guarantee.
2. The paid market currently consists mostly of subscription traps. That hurts trust, and it also gives an honest player an obvious way to stand out.
3. OTAs bundle the service, which puts a low ceiling on price (Wizz charges €1.50).

---

## 2. What airlines already do: windows, cut-offs and fees

### 2.1 European airlines

| Airline | Own automatic check-in? | Online check-in opens | Online closes | Airport check-in fee | Sources |
|---|---|---|---|---|---|
| **SWISS** | **Yes, free.** Boarding pass by e-mail. Not available from Dubrovnik, Nis, Pula, Split, Tirana or Toulon. If data is missing, you are notified ~16–20h before departure | 23h | (desk times vary by airport) | Free | [SWISS](https://www.swiss.com/ch/en/fly/check-in/online-check-in), [previous-day check-in](https://www.swiss.com/ch/en/fly/check-in/previous-day-check-in) |
| **Lufthansa** (and the LH-booked group) | **Yes, free, Schengen-only.** Register via the booking-confirmation link (automatic for some profiles). Pass by SMS or e-mail ~23h before departure | 23h | | Free | [Lufthansa](https://www.lufthansa.com/ch/en/automatic-check-in) |
| **Austrian** | Not confirmed in search (group-level automation exists) | 47h | | Free | [Austrian FAQ](https://www.austrian.com/al/en/faq-check-in), [LH Group](https://business.lufthansagroup.com/ch/en/program/experts/at-the-airport/check-in) |
| **Brussels Airlines** | Not confirmed | 24h | | Free | [LH Group](https://business.lufthansagroup.com/ch/en/program/experts/at-the-airport/check-in) |
| **Eurowings** | Not confirmed | 72h | | (not checked) | [LH Group](https://business.lufthansagroup.com/ch/en/program/experts/at-the-airport/check-in) |
| **Edelweiss** | No own feature found. LX-numbered flights use SWISS (auto) check-in | 23h (LH Group says 30h) | 1h | Free | [Edelweiss](https://www.flyedelweiss.com/fr/en/fly/at-the-airport/check-in/online-check-in.html) |
| **KLM / Air France** | No auto check-in. The pass is delivered automatically once *you* check in | 30h (24h US) | | Free | [KLM](https://www.klm.com/information/airport/check-in-times), [Air France](https://wwws.airfrance.fr/en/information/aeroport/enregistrement) |
| **British Airways** | Not found | 24h | | Free | [BA](https://www.britishairways.com/content/information/checking-in-and-boarding/checking-in) |
| **SAS** | Not found | 30h | 1h | Free | [SAS](https://www.flysas.com/ie-en/travel-info/check-in-boarding) |
| **TAP** | Not found | 36h (24h USA) | (desks close 45 min, 60 min intercont. at LIS/OPO) | Free | [TAP](https://www.flytap.com/en-pt/check-in), [Airadvisor](https://airadvisor.com/en/airline-check-in/tap-air-portugal) |
| **Vueling** | Not found | Depends on fare: Basic/"Fly Light" 24h (15 days with paid seat). Fly/Fly Grande right after booking. Club 7 days | 50 min (official, with exceptions) | (not checked) | [Vueling Professionals](https://www.vueling.com/en/blog-professionals/vueling-agencies/online-check-in/) |
| **easyJet** | No (OTAs offer it) | **30 days** | 2h | Sources conflict: TPG says free at desk. A 2022 chart lists £55 with a free option if you can't check in online | [easyJet](https://www.easyjet.com/en/help/preparing-to-fly/online-checkin), [TPG](https://thepointsguy.com/airline/everything-you-need-to-know-about-flying-easyjet), [Consumer Council 2022](https://www.consumercouncil.org.uk/sites/default/files/2022-04/Airline_Additiona_Charges_2022.pdf) |
| **Ryanair** | **No** (hostile to third parties) | 24h with random seat. **60 days** with paid seat | **2h** | **€/£55 per pax** (€30 from Spain, €40 from Austria) | [Ryanair fees](https://www.ryanair.com/content/ryanair/ie/en/useful-info/help-centre/fees.tab-content.html), [When can I check in](https://help.ryanair.com/hc/en-me/articles/12888949622417-When-can-I-check-in) |
| **Wizz Air** | **Yes, paid add-on** ("Auto Check-in", from ~€1.50 per pax per flight, included in WIZZ Plus). AirHelp says it runs 50h out | 24h with random seat. 30 days with paid seat | 3h | ~€30–50 at the desk (~€13 if pre-booked). Sources vary | [Wizz help](https://ssr-weu2.wizzair.com/en-gb/help-centre/check-in-and-boarding/check-in/check-in-process), [BTN launch](https://www.breakingtravelnews.com/news/article/wizz-air-launches-auto-check-in-service), [Europakonsument](https://europakonsument.at/en/page/tips-check-wizz-air), [AirHelp](https://www.airhelp.co.uk/airlines/wizz-air/online-check-in/) |

### 2.2 Ryanair details that matter for the pitch

- **Fee:** €/£55 per passenger, per flight, if online check-in isn't done more than 2h before departure ([fees](https://www.ryanair.com/content/ryanair/ie/en/useful-info/help-centre/fees.tab-content.html)). There is a steady stream of press about it, e.g. [£110 for an elderly couple](https://www.aol.com/passengers-fury-ryanair-charges-them-082339523.html), [a passenger refusing to fly](https://www.nationalworld.com/community/ryanair-passenger-so-angry-at-check-in-desk-fees-that-she-refuses-to-board-flight-5161035). Ryanair's line is that "a reminder e-mail is sent 24h before".
- **Austria:** the Supreme Court (OGH, VKI case, published June 2026) held 14 of 15 clauses unlawful, including the €55 check-in fee. This was an injunction, not damages, and VKI says Austrians can reclaim fees. Whether Ryanair has changed its practice outside Austria is not confirmed ([VKI PDF](https://vki.at/system/files/2026-06/2026-06-29_PA_Ryanair.pdf), [OMAAT](https://onemileatatime.com/news/court-rules-ryanair-cant-charge-check-in-boarding-passes/), [Paddle Your Own Kanoo](https://www.paddleyourownkanoo.com/2026/06/30/ryanairs-loathed-airport-check-in-fee-ruled-illegal-by-austrian-court-in-major-win-for-consumer-rights-group/)). Risk: if the ruling spreads to other countries, the fee pitch gets weaker.
- **Digital-only boarding passes since 12 Nov 2025.** Ryanair's help centre says screenshots are "acceptable at most airports". Morocco is an exception (paper issued free). Portugal's ANAC has pushed back on refusals ([Which?](https://www.which.co.uk/news/article/are-print-off-ryanair-boarding-passes-being-scrapped-airaH2e1x3Uo), [Skift](https://skift.com/2025/03/05/exclusive-ryanair-confirms-exceptions-to-new-100-paperless-boarding-rule/), [Ryanair DBP](https://help.ryanair.com/hc/en-ba/articles/39758769113105-Digital-Boarding-Pass)).
- **Desk closing:** officially 40 min before departure. One low-quality source claims 60 min from Nov 2026; this is **unverified** ([mightytravels](https://www.mightytravels.com/2026/11/ryanair-check-in-deadline-2026-pay-55-at-airport-or-free-2-hours-before/), [Ryanair help](https://help.ryanair.com/hc/en-me/articles/12888949622417-When-can-I-check-in)).
- **Third-party detection:** bookings Ryanair believes came from unauthorised agents must pass "verification", either Express (GetID face match, €0.59) or Standard (free, up to 7 days) ([verification hub](https://www.ryanair.com/ie/en/lp/explore/verification-hub)). Automated check-in on a *direct* booking could plausibly trigger similar bot or verification flags. **This needs a spike test.**

### 2.3 The founder's own story

A desk that closes 50 min before departure suggests a full-service carrier or Vueling (whose online check-in also closes at 50 min). If the flight was SWISS or Lufthansa Schengen, **the airline already offered free automatic check-in**, so the honest fix is "turn it on". Frame the founder story around LCCs and "I didn't know, and nobody told me", not "airlines don't do this".

### 2.4 Southwest (USA)

Southwest ended open seating on **27 Jan 2026** and moved to assigned seats with group boarding. Basic fares get a seat at check-in; all other fares choose at booking. The 24h check-in race, which gave the old Southwest bots their reason to exist, is gone ([Fortune](https://fortune.com/2026/01/28/50-year-tradition-of-southwest-airlines-letting-you-choose-your-own-seat-comes-to-an-end/), [TPG](https://thepointsguy.com/news/southwest-airlines-assigned-seating-boarding-process-launch), [WTOP](https://wtop.com/lifestyle/2026/01/what-travelers-can-expect-as-southwest-airlines-introduces-assigned-seats/)). EarlyBird had sold for US$15–99 one-way ([Southwest fees](https://mobile.southwest.com/html/customer-service/travel-fees.html)), which shows how much people will pay to avoid the alarm clock. That market has now mostly gone. **Do not enter the US.**

---

## 3. Feasibility and legal

### 3.1 Technical paths (best to worst)

1. **Buy instead of build:** become a Travelfusion tfOnlineCheckin customer. It covers "any flight in the global inventory", returns APIS requirements dynamically, and delivers IATA-compliant boarding passes with success/failure webhooks ([Travelfusion](https://corporate.travelfusion.com/products-services/tf-onlinecheckin)). Unknowns: price per check-in, minimum volume, whether it accepts a tiny consumer reseller, and its Ryanair success rate. **Action: request terms (needs the founder's go-ahead, since this report contacted no one).**
2. **Airline-native routes where they exist:** Lufthansa Group already offers free auto check-in and has check-in deeplinks for partners ([LH developer deeplinks](https://developer.lufthansa.com/docs/api_partner/customer_deeplinks/Checkin_Deeplinks)). For these airlines, just route the user to the native feature.
3. **GDS / DCS APIs:** Amadeus Altéa automated check-in is sold **to airlines**, and the Amadeus self-service developer portal **shut down on 17 Jul 2026**, leaving enterprise access only. Its public "Check-in Links" API only returned URLs ([PhocusWire](https://www.phocuswire.com/amadeus-shut-down-self-service-apis-portal-developers), [Amadeus blog](https://amadeus.com/en/insights/blog/automated-check-in-is-the-way-forward), [Ignav](https://ignav.com/docs/amadeus-self-service-shutdown)). Sabre has a DCCI check-in API, but it is airline- or agency-contracted. NDC order servicing is in practice limited to contracted sellers. **Dead end for a solo startup.**
4. **Own browser automation / private-API calls per airline:** fastest to prototype and most fragile (bot protection, app-only flows, CAPTCHAs, ID verification). It is also the riskiest legally (§3.2).

### 3.2 Terms of service and screen scraping

- **Ryanair's terms of use** forbid "use of any automated system or software, whether operated by a third party or otherwise, to extract any data from this website for commercial purposes", and they bind anyone acting "directly or through a third party" ([Ryanair ToU](https://www.ryanair.com/ie/en/lp/legal/terms-of-use)). Auto check-in also *writes* data rather than only extracting it, which arguably still falls within "automated system… commercial purposes".
- **CJEU C-30/14 *Ryanair v PR Aviation* (2015):** where a database is not protected by copyright or the sui generis right, the owner **may restrict use by contract** (website terms). Ryanair can enforce its ban on scraping ([Pinsent Masons](https://www.pinsentmasons.com/out-law/news/website-operators-can-prohibit-screen-scraping-of-unprotected-data-via-terms-and-conditions-says-eu-court-in-ryanair-case), [Kluwer](https://legalblogs.wolterskluwer.com/copyright-blog/ryanair-ltd-v-pr-aviation-bv-contracts-rights-and-users-in-a-low-cost-database-law/)).
- **Ireland:** the High Court granted Ryanair a **permanent injunction** against Flightbox (a scraper for OTAs) and held it bound by the terms of use. This is Ryanair's own account ([Ryanair](https://corporate.ryanair.com/news/ryanair-welcomes-high-court-ruling-confirming-screenscraping-is-unlawful/?market=sk)).
- **US, *Ryanair v Booking Holdings*:** a jury found a CFAA violation (Jul 2024). The judge then held that Ryanair had not proved the US$5,000 loss threshold (Jan 2025). Ryanair appealed (3d Cir. No. 25-1374), the docket was terminated in Aug 2025, and a Ryanair 6-K says the case **settled** ([Reuters/Inc](https://www.inc.com/reuters/judge-finds-bookingcom-illegally-scraped-ryanair-website.html), [Goldman blog](https://blog.ericgoldman.org/archives/2024/08/ryanair-v-booking-cfaa-trial-ends-with-strangest-possible-outcome-guest-blog-post.htm), [EFF](https://www.eff.org/deeplinks/2025/07/ryanairs-cfaa-claim-against-bookingcom-has-nothing-do-actual-hacking), [CourtListener](https://www.courtlistener.com/docket/70708980/authorities/ryanair-dac-v-booking-holdings-inc/), [Ryanair 6-K](https://www.sec.gov/Archives/edgar/data/0001038683/000110465926076243/tmb-20260331xex99d1.pdf)). Lesson: Ryanair will litigate for years, even against a giant.
- **The counterweight:** Italy's AGCM fined Ryanair **€255.8m** (23 Dec 2025) for abusing its dominance against OTAs, including facial-recognition hurdles and payment blocking. Ryanair is appealing ([AGCM](https://en.agcm.it/en/media/press-releases/2025/12/A568), [Irish Times](https://www.irishtimes.com/business/2025/12/23/ryanair-fined-255m-by-italian-watchdog-over-travel-agent-dealings/)). Regulators are increasingly sceptical of Ryanair blocking intermediaries. Still, a solo founder cannot afford to be the test case.
- **Practical reading (not legal advice):** acting as the passenger's agent, on their own direct booking, at their instruction, for check-in only (no fare scraping or resale), sits in a much better position than Booking or Flightbox. Even so, it most likely **breaches Ryanair's terms by contract**, and the realistic outcomes are blocking or a cease-and-desist, not damages. **Get a one-hour opinion from a Swiss/Irish IT lawyer before launching Ryanair.** easyJet and Wizz have not been seen suing check-in helpers, but their terms were not reviewed here. Check them in the spike.

### 3.3 Personal data (GDPR and Swiss revFADP)

- **Data held:** PNR, name, e-mail, and, for many routes (non-Schengen, UK, some LCCs), **passport or ID number, nationality, date of birth and expiry** (APIS). Passport data is generally **not** a GDPR Art. 9 "special category" ([dev.to guide](https://dev.to/custodiaadmin/gdpr-for-travel-agencies-and-tour-operators-booking-data-passports-and-international-transfers-3c51)). It is, however, high-risk for identity theft, and regulators enforce data minimisation strictly on ID copies ([EDPB decision 2024/08](https://www.edpb.europa.eu/system/files/2025-04/ee-2024-08-decision-public.pdf), [EDPB dehe 2020-06](https://www.edpb.europa.eu/sites/default/files/article-60-final-decisions/dehe_2020-06_lawfulness_of_the_processing_decisionpublic.pdf)).
- **Legal basis:** contract performance (Art. 6(1)(b)), the same basis airlines use for APIS ([Discover Airlines notice](https://www.discover-airlines.com/xx/en/legal/data-protection-information/privacy-policy-of-discover-airlines)).
- **Switzerland (revFADP, in force Sep 2023):** fines up to **CHF 250,000 on the responsible individual**, not the company, for example for breaching minimum data-security or cross-border-transfer duties. These fines cannot be insured. The privacy notice must name the destination countries of transfers ([EDÖB guide](https://www.edoeb.admin.ch/dam/en/sd-web/uZlw439wGOR9/Leitfaden%20Das%20neue%20Datenschutzgesetz%20aus%20Sicht%20des%20ED%C3%96B_20221009_EN.pdf), [CMS](https://cms.law/en/media/local/cms-vep/files/publications/publications/revision-of-the-swiss-federal-act-on-data-protection-final), [Global Law Experts](https://globallawexperts.com/news/fadp-fines-switzerland)). As a Zurich founder you are personally exposed.
- **Design rules:**
  - Don't store passport numbers by default; ask for them just in time, per booking.
  - Encrypt with per-user keys.
  - Delete the PNR and documents 24–72h after the flight. Ryanair keeps Express-verification data for 24h, and Frontex deletes passport scans after at most 1 week ([Frontex](https://www.frontex.europa.eu/transparency/data-protection/travel-to-europe-application)).
  - Host in CH/EU.
  - Never ask for airline account passwords if PNR + surname is enough.
  - Never read the whole inbox: use a dedicated forwarding address, not OAuth access to the mailbox. This is also a trust point, since the fleeceware sites offer "AI inbox scanning".

### 3.4 Apple Wallet / Google Wallet

- **Apple:** signing a `.pkpass` requires a paid Apple Developer Program account and a **Pass Type ID certificate**. `passTypeIdentifier` and `teamIdentifier` in `pass.json` must match the certificate. Passes stay valid if the cert later expires, but they can no longer be updated ([Apple: building a pass](https://developer.apple.com/documentation/walletpasses/building-a-pass.md), [Apple account help](https://developer.apple.com/help/account/capabilities/create-wallet-identifiers-and-certificates/)). The boarding-pass style with Aztec/PDF417/QR barcodes is supported. iOS 26 "semantic" airline passes add live gate and delay updates, intended for airline passes ([WWDC25](https://developer.apple.com/videos/play/wwdc2025/202/), [semantic tags](https://developer.apple.com/tutorials/data/documentation/walletpasses/creating-an-airline-boarding-pass-using-semantic-tags.md)).
- **Google Wallet:** you need an Issuer account. FlightClass/FlightObject are per flight and per passenger. Non-airline passes are tagged as lower-trust ("SELF_ATTESTED" vs "ISSUER_VERIFIED" in the mdoc schema) ([Google terminology](https://developers.google.com/wallet/tickets/boarding-passes/resources/terminology), [mdoc schema](https://developers.google.com/wallet/tickets/boarding-passes/resources/mdoc-schema)). Whether Google approves non-airline flight issuers in general is **unverified**. Fallback: a generic pass type.
- **Re-encoded BCBP at the gate:** the gate scanner reads the IATA BCBP string (Res. 792) and checks it against the airline's departure-control system. A digital-signature field exists but is rarely used in practice ([IATA BCBP guide v7](https://www.iata.org/contentassets/1dccc9ed041b4f3bbdcf8ee8682e75c4/2021_03_02-bcbp-implementation-guide-version-7-.pdf), [Wikipedia](https://en.wikipedia.org/wiki/Boarding_pass), [Scandit parser](https://docs.scandit.com/data-capture-sdk/ios/parser/iata-bcbp.html)). Three things suggest a pass with the **byte-identical barcode string** scans fine: Ryanair accepts screenshots at most airports, Wallet-converter apps are widely used, and Kiwi's re-skinned Ryanair passes were scanned. **Rules:**
  1. Copy the barcode payload exactly. Never re-generate fields.
  2. Keep the airline's PDF or app pass as the primary document, with our Wallet pass as a convenience copy.
  3. Ryanair's policy names its app as the official channel, so tell Ryanair users to also keep the pass in the Ryanair app.
  4. Don't brand the pass to look like the airline's own (Kiwi/Ryanair 2021 dispute: [CAPA](https://centreforaviation.com/members/direct-news/ryanair-passengers-issued-fake-boarding-passes-by-kiwicom-571998)).

---

## 4. Market sizing and willingness to pay

### 4.1 Top-down (all rough, **(est.)** unless cited)

- EU air passengers in 2025: **1.09 bn** ([Eurostat via Brussels Times](https://www.brusselstimes.com/2439820/eu-air-passengers-reach-1-09-billion-but-latvia-sees-rare-decline)). Zurich: **32.6 m** in 2025 ([Flughafen Zürich](https://report.flughafen-zuerich.ch/2025/ar/en/traffic-volumes-zurich-site)).
- Ryanair FY26: **208.4 m passengers**, ancillaries €4.99 bn (≈€24 per pax) ([Ryanair FY26](https://corporate.ryanair.com/news/ryanair-2025-26-pat-rises-40-to-e2-26bn-pre-except-traffic-grows-4-to-208m-despite-boeing-delays/)). Ryanair does not disclose check-in fee revenue.
- **Fee pool (est.):** if 0.3–1% of Ryanair passengers pay the desk fee, that is 0.6–2.1 m × €55 ≈ **€35–115 m/yr** paid by people who forgot. Add Wizz (~60 m pax/yr, not sourced here). This is the pain pool, not our revenue.
- **Serviceable market (est.):** frequent leisure LCC flyers in DACH who book direct and fly at least 4 one-way LCC segments a year. Out of ~25–35 m DACH residents who fly, perhaps 2–4 m. At 0.1% penetration that is 2–4k paying users. At CHF 19–29/yr, **ARR is CHF 40–120k**. That is a **side-business scale outcome**, not venture scale, unless it expands EU-wide (×10 at most) or goes B2B or white-label.

### 4.2 Willingness-to-pay anchors

| Anchor | Price |
|---|---|
| Wizz Auto Check-in | from €1.50 per pax per flight ([BTN](https://www.breakingtravelnews.com/news/article/wizz-air-launches-auto-check-in-service)) |
| AirlineCheckins Basic (2018) | €4.99 per 3 months ([Computerwoche](https://www.computerwoche.de/article/2776435/checkin-leichtgemacht.html)) |
| App in the Air premium | ~US$30/yr |
| TripIt Pro | US$49/yr |
| Flighty Pro | ~US$60–70/yr |
| Southwest EarlyBird (until Jan 2026) | US$15–99 one-way |
| Fleeceware "concierges" | £/€49–79 per **quarter** (people pay it, but mostly unknowingly) |
| The loss avoided | Ryanair €55, Wizz ~€30–50 per pax per flight |

### 4.3 Recommended presale pricing

- **Founding Year: CHF/€19.** One-time payment, unlimited flights for 12 months from launch, the whole household on the same booking, **no auto-renew** (we'll ask before renewal).
- **Single trip: CHF/€3.90 per one-way booking (all passengers)**, mainly as an anchor. Most buyers should pick the year.
- **Fee guarantee:** if we accepted the booking at least 24h before the window opens and fail to check you in, we refund the airport check-in fee, capped at €55 per pax per flight (Kiwi does the same, [Kiwi](https://www.kiwi.com/help/search/article/306)). Budget it as an insurance cost. At a 2% failure rate and 6 flights per user per year, expected cost is ~€6.6 per user per year **(est.)**. That is affordable at €19 only if the failure rate stays under ~3%, so the guarantee should start with easyJet and Wizz and be extended to Ryanair after the spike.
- **Why not a subscription at launch:** the category is full of subscription traps, so "one payment, no renewal" is itself the marketing.

---

## 5. Go-to-market: first 100 paying customers in 30 days

### 5.1 Positioning and messaging

- **Promise:** "Never pay €55 to check in again. Add your booking once; we check you in the second it opens and put the boarding pass in your Wallet. One price, no subscription trap."
- **Proof points:** a short founder story (missed flight, 50-min desk), a guarantee badge, a "what we don't do" list (no inbox access, no passport storage, no auto-renew), and a comparison with the £79-per-quarter sites (factual, no names in ads).
- **Honesty rules:**
  - State up front that SWISS and Lufthansa do this for free on Schengen flights, and link to it. This builds trust.
  - Name the airlines supported at launch, and nothing else.
  - State the launch date plus an **automatic refund if not launched by date X**.

### 5.2 Presale mechanics (honest pre-orders)

- **Landing page:** an airline picker, a "how often do you fly LCCs" question, then a Stripe Checkout pre-order for CHF/€19. Payment can be authorised and captured, or captured immediately with a refund-anytime policy. Pre-orders are **refundable on request until launch, and automatically if not launched by [date]**.
- **Free waitlist** for people who won't pay yet, used to measure the drop-off between interest and payment.
- **Swiss/EU consumer law:** clear seller identity (Impressum), terms, privacy notice naming CH/EU hosting. The 14-day EU withdrawal right is superseded by refund-anytime.
- **Track by source:** UTM tags on every channel; record airline mix and flights per year.

### 5.3 Channels (budget about CHF 1,000–1,500 total)

| Channel | Tactic | Target |
|---|---|---|
| **Founder story on LinkedIn and X** | One authentic post about missing the flight because the desk closed 50 min out, then what was learned (airline windows table), ending with a link to the pre-order. Follow with a build-in-public thread 2× per week | 3–5k views, 30 pre-orders |
| **Reddit** (r/travel, r/ryanair if active, r/askswitzerland, r/zurich, r/digitalnomad, r/solotravel) | **Read each sub's self-promotion rules first.** Contribute the check-in-window cheat sheet as a genuinely useful post. Mention the product only where allowed (some subs have weekly promo threads). Answer "I got charged €55" threads | 20 pre-orders |
| **TikTok / Reels / Shorts** | 15-second hooks: "Ryanair charged me €55 to print a boarding pass", "check-in opens at 07:14 – here's what happens". Countdown screen recording of a real auto check-in | 15 pre-orders |
| **Google Search Ads** | Keywords like "ryanair check in fee", "forgot to check in ryanair", "wizz air check in fee", "easyjet check in". **Never put airline trademarks in ad copy or imply affiliation** ([Google trademark policy](https://support.google.com/adspolicy/answer/6118), [EU/EFTA keyword restrictions](https://support.google.com/adspolicy/answer/3041059)). Expect to bid against the fleeceware sites; ad copy should say "one-time price, no subscription". Cap at CHF 500 | 15 pre-orders, CAC check |
| **Product Hunt** | Launch in week 3 with the "honest alternative to £79-per-quarter traps" angle and a Wallet demo GIF | 10 pre-orders, press |
| **SEO content** (slower, start on day 1) | An "Airline check-in windows & fees 2027" table page (this report's §2). It competes with AirHelp/Opodo guides, but long-tail DACH terms are reachable | Long-term |
| **Swiss expat/frequent-flyer communities** | English-speaking Zurich/Basel expat groups and newsletters; posting only where allowed | 10 pre-orders |

(The founder must post personally. This report contacted and posted nothing.)

### 5.4 Thirty-day plan

| Week | Activities |
|---|---|
| 1 | Landing page and Stripe pre-order. Founder post. Reddit cheat-sheet post. Start the **technical spike**: 20 real (own or friends') bookings across easyJet, Wizz and Ryanair. Request Travelfusion terms |
| 2 | Google Ads test (CHF 250). 3 short videos. Ask the first 10 buyers for 15-minute interviews (which airline, how often, what they fear) |
| 3 | Product Hunt. Second founder post with numbers. Ads at CHF 250 more, reallocated to the best keyword |
| 4 | Count up, run the go/no-go review, decide the build plan |

### 5.5 Go / no-go metrics

| Metric | Go | Kill / pivot |
|---|---|---|
| Paid refundable pre-orders | **≥ 100** | < 40 |
| Visitor → pre-order conversion | ≥ 3% | < 1% |
| Waitlist → pay conversion | ≥ 15% | < 5% |
| Blended CAC (paid channels) | ≤ CHF 15 | > CHF 30 |
| Share of buyers citing Ryanair/Wizz/easyJet | ≥ 60% | Mostly SWISS/LH (they already have it for free) |
| Refund requests before launch | < 15% | > 30% |
| Technical spike | ≥ 18/20 check-ins succeed, no account blocks or verification triggers | Ryanair blocks or flags → drop Ryanair or switch to Travelfusion |
| Legal opinion | "contract risk only, manageable" | "high risk of injunction" for Ryanair → exclude Ryanair |

---

## 6. Verdict, wedge and risks

### 6.1 Verdict

**Conditionally viable as a lean side business with a clear trust angle. Not venture-scale. Not worth building as "all airlines".** Two well-resourced attempts at the generic version (AirlineCheckins, App in the Air) died. What has changed since then works for you:
1. Ryanair went app-only and keeps the €55 fee, so the cost of forgetting is now concrete.
2. Fleeceware sites have shown both that demand exists and that a "no subscription, guaranteed" brand has room to stand out.
3. Wallet tooling is mature.

Several things work against you:
- Full-service airlines and OTAs give the service away free.
- Wizz sells it for €1.50.
- Ryanair is legally hostile.
- The Austrian ruling could eventually wipe out the €55 pitch in more countries.

### 6.2 Wedge (support first)

1. **easyJet**, the main LCC at Basel and Geneva. Its 30-day window means a booking added late is still fine, and there is no known hostility to helpers. The pain is lower (desk fee unclear, probably free), so pitch it as "it's done" convenience.
2. **Wizz Air:** clear desk fee and a 3h cut-off. Wizz's own €1.50 add-on proves people accept the idea. Our edge is that it covers all your airlines, works for bookings made without the add-on, and comes with a Wallet pass and a guarantee.
3. **Ryanair** (biggest pain, biggest risk): only after the spike and the legal opinion, ideally through Travelfusion. Until then, offer a **"Ryanair guard"**: an aggressive reminder flow (SMS + push + phone-call fallback at T-24h, T-6h and T-3h, with a one-tap deeplink). This is legally clean and still prevents most €55 fees.
4. **SWISS / Lufthansa Group / Edelweiss:** do not automate. Detect these bookings and tell the user to enable the airline's free auto check-in. That costs nothing and earns trust.

### 6.3 Top risks and mitigations

| # | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| 1 | **Ryanair legal action or technical blocking** (ToU, CJEU PR Aviation, Flightbox injunction, identity-verification flags) | High / High | Start without Ryanair automation ("Ryanair guard" reminders). Get a legal opinion. Prefer Travelfusion as the contracted processor. Agent-of-passenger design (own booking, explicit mandate, check-in only). Never brand passes as Ryanair's |
| 2 | **Trust and channel poisoning by fleeceware.** Users and Google treat the category as a scam; chargebacks; ad disapprovals | High / High | One-time price, no auto-renew, refund-anytime, visible guarantee, real company with Swiss address, no inbox access. Lean on founder-story organic channels over ads. Answer reviews publicly |
| 3 | **Commoditisation / no reason to pay.** SWISS/LH free, Wizz €1.50, OTAs bundle, the Austrian fee ruling spreads | Medium / High | Focus on LCC direct bookers. Sell the *guarantee* and "all your airlines in one place + Wallet". Keep costs near zero (serverless, Travelfusion pay-per-use) so CHF 40–120k ARR is still a good side business. Explore B2B/white-label (corporate travel, Swiss travel agencies) if consumer pre-orders fall short |
| 4 | Personal liability under revFADP for passport-data security | Low–Medium / High | Don't store passport data by default. Encrypt. Delete 72h after flight. CH/EU hosting. Records of processing. Short DPIA |
| 5 | Wallet pass rejected at the gate | Low / Medium | Byte-identical BCBP. Keep the airline pass as primary. Guarantee covers re-issue costs. Collect gate-scan feedback |
| 6 | Single-founder ops load (failed check-ins at 3am, APIS prompts, seat-selection edge cases) | Medium / Medium | Start with 3 airlines. Automated failure alerts to the user with a deeplink fallback at least 3h before the cut-off. Cap beta users |

---

## Appendix A: open questions to verify before building

1. Travelfusion tfOnlineCheckin: price, minimums, Ryanair/easyJet/Wizz success rate, whether it allows consumer resale (requires contact; founder to approve).
2. easyJet: current airport check-in cost and the terms-of-use clause on automated access.
3. Wizz: current Auto Check-in price per route; whether it is blocked for bookings without the add-on (watch the spike).
4. Ryanair: confirm whether desks close at 40 or 60 min from Nov 2026, and whether the Austrian ruling changed fees elsewhere.
5. Google Wallet: whether non-airline issuers can use FlightClass in production.
6. Whether SWISS/LH auto check-in covers SWISS-operated non-Schengen flights (pages say Schengen-only for LH).

## Appendix B: source quality notes

- mightytravels.com, camli.com and some PDF "guides" hosted on unrelated .gov/.edu domains are SEO spam with fake phone numbers. They were ignored or flagged.
- The Ryanair v Booking "appeal win" headline (ch-aviation) seems to describe the January 2025 *district court* ruling, not an appellate decision.
- Wizz desk fee amounts vary by airport and over time. No official 2026 fee table was found.
