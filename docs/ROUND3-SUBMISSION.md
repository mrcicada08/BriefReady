# BriefReady: Round 3 submission

Round 3 asked for two things: fix the bugs and unfinished parts listed in our Round 2 build report, and deliver the three improvements we proposed. This page maps each judging criterion to where the evidence is.

**Live demo:** https://briefready-nch2.onrender.com/ · **Repository:** https://github.com/mrcicada08/BriefReady

| Criterion | Points | Where to look |
|---|---|---|
| Completeness | 25 | Section 1 (every Round 2 bug, with its fix and test) and Section 2 |
| The three improvements delivered | 20 | Section 2 |
| Reliability under normal use | 20 | Section 3 |
| Usability and real-world fit | 20 | Section 4 |
| Documentation and roadmap | 15 | Section 5, [`ROADMAP.md`](ROADMAP.md), [`CHANGES.md`](CHANGES.md) |

## 1. Round 2 known bugs: what we did

Every row lists the bug exactly as our Round 2 build report stated it.

| Round 2 known bug | Status | What changed | Test |
|---|---|---|---|
| The live AI path was not covered by automated tests | **Fixed** | A fake Gemini client can be plugged into the real code path. Tests cover a valid reply, a malformed reply that is retried, a 429 rate limit that waits and succeeds, a 503 that gives up and falls back, a timeout that cancels the call, the OpenAI backup, and the diagnostic page. | `tests/modelPath.test.ts` (8 tests) |
| The grounding check was too strict (a weekday caused a rewrite) | **Fixed** | Details in a summary are now checked against the whole sentence the quote sits in, not just the quote. "Friday 15 March" quoting "by 15 March" from "Launch is Friday, by 15 March" stays Confirmed. Details from a *different* sentence are still rejected. | `tests/round2Bugs.test.ts` |
| Vague words were read too broadly ("quick fix" → deadline; "premium", "world class" → budget and sign-off) | **Fixed** | "quick" no longer matches "quick fix / job / task / call / question"; "premium", "high quality" and "world class" now only make the visual style Unclear. | `tests/round2Bugs.test.ts` |
| Rule detectors were conservative ("the login screen" in a small-tweak message counted as a confirmed feature) | **Fixed** | A feature named with "the / our / my / existing" ("the login screen should look nicer") refers to something that already exists, so it is no longer a new confirmed feature. "an app with login" still is. | `tests/round2Bugs.test.ts` |
| English only | **Partly fixed** | Six common Hinglish rules added: *jaldi*, *kal tak / agle hafte*, *sasta / kam budget*, *accha sa / badhiya*, *waghera*, *jo aapko theek lage*. Each says which checklist item it leaves open. Full Hindi and other languages remain on the roadmap. | `tests/round2Bugs.test.ts` |
| A repeated phrase was highlighted only the first time | **Fixed** | Every other whole-word occurrence is now highlighted too, labelled "(repeated)". | Seen in the request pane |
| Phone masking needed 10–13 digits | **Fixed** | 7–9-digit numbers are masked when a phone word comes first ("call me on 2345 6789", "landline 0431 234567"). Budgets, room numbers and dates are still left alone. | `tests/round2Bugs.test.ts` |
| The OpenAI backup and thinking level were untested | **Partly fixed** | The backup is now tested end to end with a mocked OpenAI response. The thinking-level setting is sent with every call and is visible in the diagnostic page. Neither has been run against the real paid services: we do not have an OpenAI key. | `tests/modelPath.test.ts` |
| The rate limit is per instance | **Open, by design** | One Render instance serves the demo, so per-instance limiting is correct for now. A shared store is on the roadmap for when we run more than one instance. | – |
| We use a free key, not the paid tier | **Open (cost)** | The app now handles free-tier limits better: it waits once and retries on a 429 or 503, `npm run eval -- --mode live` waits between requests, and every fallback states its reason. The paid tier is a team decision about cost, not code. | `tests/modelPath.test.ts` |

**Also fixed:** the live evaluation on GitHub showed every request falling back to the rules (0 of 30 reached the model) with no reason recorded. The evaluation now records and prints the reason for every fallback, and `GET /api/health/model` shows whether the key, model and quota work.

## 2. The three improvements

All three are built exactly as described in our Round 2 build report, and they follow the same rule as the rest of the app: the client's words are never invented, and anything that is the freelancer's own number is labelled as such.

### Improvement 1: Budget and effort estimator (Estimate tab)

| What the report promised | Built |
|---|---|
| Hours ranges for each confirmed deliverable, suggested per project type | Yes. Lines are created only from Confirmed scope, with the quantity taken from the client's words ("5 pages" → 5 × 3–6 h). Each line shows its basis: *"Suggested 3–6 h per page, from the client's '5 pages'"*. |
| Labelled as the freelancer's estimate | Yes. The tab says every number is *your estimate, never the client's words*; the copied text starts "(my estimate)". |
| The freelancer enters a rate | Yes, with currency (₹ $ € £), hours per day, and every hour editable. |
| A risk buffer for Unclear and Missing items | Yes. Suggested from the open items, weighted by priority, capped at 40%, with a "Why 15%?" breakdown. The buffer only widens the high end. |
| A low–high cost and time range | Yes: hours, working days and cost. |
| Compared with the client's stated budget | Yes: *"₹15,000 covers about 82% of your low estimate"*, *"fits within"*, or *"the client gave two different budgets"*. |
| Copyable into a quote | Yes: **Copy estimate for a quote**, and **Quotation as PDF**: a one-page quotation (project, client and your name, confirmed scope, breakdown, total, valid for 14 days) printed or saved as PDF by the browser. Open points are listed as assumptions, never as things the client agreed. The estimate is also in the Markdown and plain-text exports. |

**Beyond the report:**
- **Other costs** (hosting, domain, software) are added to both ends of the quote.
- **A rate per work item** (for example, design and development at different rates). Empty means your usual rate.
- **A fixed-price option** shows what the price works out to per hour, and warns if the high end of your estimate would pay less than your usual rate.
- **A cost breakdown:** work items, reviews and handover, contingency, other costs.

Review rounds come from the client when they stated them, and are otherwise marked "your assumption, not confirmed by the client". **Add newly confirmed scope** adds lines after a client reply without losing your edits.

### Improvement 2: Follow-up mode (Client Questions tab)

| What the report promised | Built |
|---|---|
| Paste the client's reply | Yes: "Client replied? Update the brief from their answer". Contact details can be masked first. |
| Open items move to Confirmed, quoting the reply | Yes. The quote is highlighted in the reply on the left, and the item shows "Client reply 1 · answer to question 2". |
| Same verification as the first request | Yes. Model answers go through the same quote, grounding, relevance and injection checks (`POST /api/followup`). The rules run if there is no model. Follow-up adds checks that replies need: <ul><li>"Not sure yet" and hedged answers ("around ₹18,000, maybe more") stay Unclear, and the next question asks about the hedge.</li><li>Our own questions quoted back in the reply, and ">" quote lines, never count as answers.</li><li>Numbered answers ("1. …") are matched to the numbered questions sent, but only when the answer fits that question. A client who answers out of order is not misread.</li></ul> |
| The brief updates | Yes: brief fields, deliverables, and the estimate and schedule (deadline and review rounds) when they are now confirmed. Fields you edited yourself are not overwritten. |
| New conflicts with the original are flagged | Yes, for budget, dates, review rounds and page counts, between the request and a reply or between two replies: "Earlier you mentioned '₹15,000', and now '₹20,000'". Both quotes are highlighted in their own text. Only counts with the same unit are compared, so "40 minutes of footage" and "an 8–10 minute video" are not a conflict. A conflict that a later reply answers is marked "Settled by Client reply N", and its question goes away. |
| Follow-up questions only for what is still open | Yes. Questions are rebuilt from the items still open; questions you wrote yourself are kept. After a reply, the question email starts "Thanks for the answers…". |

Every reply is kept, with its date, mode and outcome ("4 confirmed, 1 still unclear, 1 conflict"), so you can follow the whole conversation.

Two more controls:
- **Undo client reply** restores the brief as it was before the latest reply (last 5 replies, kept in memory).
- **The client's words beat your note.** An item you resolved yourself is replaced only when the client confirms it in their own words, and your note is kept beside it ("Replaces your note: …").

### Improvement 3: Deadline planner with calendar export (Schedule tab)

| What the report promised | Built |
|---|---|
| Milestones built from the confirmed deadline, review rounds and effort estimate | Yes. Start, first draft (60% of the effort), each review round (client feedback due, revised version sent), final revisions and handover, in working days. |
| Adjustable | Yes. Move any date ("moved by you"), add your own milestones, set client review days, work on weekends, or set the deadline yourself when the client was vague (labelled "set by you"). |
| Says whether it fits | Yes: fits, tight or late, with days to spare or over, and the latest start date. |
| Exports as .ics for Google, Apple and Outlook | Yes. A standard calendar file (RFC 5545). You choose: <ul><li>all-day events, or timed blocks with a time and length;</li><li>the reminder (none, at the start, 1 hour, 1 day, 2 days or 1 week before);</li><li>reminders for client-facing milestones only, or for all of them.</li></ul> A note on each milestone goes into its event. There is also a one-click Google Calendar link for each milestone. |
| No sign-in, nothing stored | Yes. The file is built in the browser. Nothing goes to our server. |

**Beyond the report: clash check against your own calendar.** Add an export of your calendar (.ics from Google, Apple or Outlook, or .csv). Milestones that fall on a busy day, such as another client's deadline, are flagged, with a one-click move to the next free working day. Repeating events, skipped dates, multi-day events, and cancelled or free time are handled. The file is read in the browser tab only: never uploaded, never saved. Our first improvement idea had a clash check; the build report dropped it, and it is now back in this form.

## 3. Reliability under normal use

| Check | Result |
|---|---|
| Automated tests (`npm test`) | **111 pass** (37 in Round 2). New: model path (8), follow-up (27), estimate and schedule (20), calendar clash check and export options (12), Round 2 bug regressions (7) |
| Type check (`npm run lint`) and production build | Clean |
| Rules-only accuracy, 30 labelled requests (`npm run eval`) | 0 fabricated Confirmed quotes; vague-term recall 98.3%; Missing found 99.4%; label agreement **97.7%** (97.0% in Round 2) |
| Model that invents details on purpose (`--mode adversarial`) | 0 fabricated Confirmed quotes; 0 invented details in any brief |
| Prompt injection, 20 attacks (`npm run eval:injection`) | 20/20 warned and blocked |
| Model failure ladder | Gemini → retry if malformed → wait and retry once if busy (429/503) → OpenAI backup → rules. Every step is tested. |
| Saved work | The analysis, replies, estimate, schedule and milestone notes are saved in the browser and survive a page reload. An imported calendar is deliberately not saved. |

The rules-only figures are measured on the same 30 requests the rules were tuned on, so they are optimistic (see `USER-TESTING.md`). The live-model run must be done by the team with a key; see Section 6.

## 4. Usability and real-world fit

The improvements come directly from what testers asked for, and from what a freelancer does next after sending the questions:

- Testers liked the ready-to-send email (5 of 10 would send it as is). The next real step is the client's reply, so follow-up mode closes the loop rather than making them start again.
- "Would use for real work: 6 yes, 4 maybe". After the questions, a freelancer's next job is a quote. The estimate turns the brief into a price range that can be pasted straight into one.
- The schedule ends in the tool freelancers already use: their calendar. It is also checked against that calendar, so a new project's review dates don't land on another client's deadline.
- The estimate ends as a quotation the freelancer can send: a PDF, or text to paste.
- Everything is editable, every number says where it came from, and nothing is sent anywhere automatically.

## 5. Documentation

| Document | Purpose |
|---|---|
| [`README.md`](../README.md) | What it does, how to run, test, configure and deploy |
| [`CHANGES.md`](CHANGES.md) | Every change, with Round 3 at the top |
| [`ROADMAP.md`](ROADMAP.md) | What is still open, and what comes next |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | The pipeline, including follow-up, estimate and schedule |
| [`TECH-STACK.md`](TECH-STACK.md) | APIs, models, data, libraries |
| [`USER-TESTING.md`](USER-TESTING.md) | Feedback results and automated checks |
| [`PRIVACY-SECURITY.md`](PRIVACY-SECURITY.md) | What leaves the browser, and how it is protected |

## 6. What the team must still do before submitting

1. Redeploy on Render and open `https://briefready-nch2.onrender.com/api/health/model`. It must show `"ok": true`. If it does not, the page says why (key, model name or quota).
2. Run `npm run eval -- --mode live` locally with the key in `.env`, then commit `docs/evaluation-live.md` and `data/eval-live.json`. This replaces the Round 2 run where 0 of 30 requests reached the model.
3. Record a short demo:
   1. Analyse the bakery sample and send the questions.
   2. Paste a reply with a hedged budget. It stays Unclear, and the conflict is flagged.
   3. Estimate: add hosting as an other cost, then download the quotation as PDF.
   4. Schedule: add your own calendar file and move a clashing milestone.
   5. Download the .ics file and open it in a calendar.
