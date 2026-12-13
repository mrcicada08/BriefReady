# What changed

## Round 3

Full mapping to the Round 3 criteria: [`ROUND3-SUBMISSION.md`](ROUND3-SUBMISSION.md).

### New features

| Feature | Files |
|---|---|
| **Follow-up mode**: paste the client's reply; answered items move to Confirmed with the reply quoted; new conflicts are flagged; questions only for what is still open | `server/followup.ts`, `src/utils/followup.ts`, `src/components/FollowUpPanel.tsx`, `POST /api/followup` in `server.ts` |
| **Estimate tab**: hours per confirmed item, rate, buffer for open items, budget comparison, copy for a quote | `src/utils/estimate.ts`, `src/components/EstimateTab.tsx` |
| **Schedule tab**: milestones from deadline, review rounds and effort; fits / tight / late; .ics export and Google Calendar links | `src/utils/schedule.ts`, `src/components/ScheduleTab.tsx` |
| Replies shown under the request with their own highlights; every quote says which text it came from | `src/components/OriginalRequestPane.tsx`, `src/components/ScopeAuditTab.tsx` |
| Estimate, schedule and replies included in Markdown and plain-text exports | `src/utils/exporters.ts` |

### Merged from the team's own improvement modules

The team built a follow-up module, a standalone deadline planner and a cost-estimator plan in parallel. Their best features were merged into the main app, with tests:

| From | Feature | Files |
|---|---|---|
| Follow-up module | Hedged answers ("around", "maybe", "I think") stay Unclear, with a question about the hedge | `server/followup.ts` |
| Follow-up module | Our own questions quoted back, and ">" lines, never count as answers | `server/followup.ts` |
| Follow-up module | Conflicts for review rounds and page counts, and between two replies (only like-for-like counts are compared) | `server/followup.ts`, `server/rules.ts` (`unitCounts`, `statesDifferentValue`) |
| Follow-up module | Earlier conflicts marked "Settled by Client reply N" once answered | `src/utils/followup.ts`, `src/components/ScopeAuditTab.tsx`, `src/types/brief.ts` |
| Follow-up module | A client's confirmed answer replaces your own resolution, keeping your note | `server/followup.ts`, `src/utils/followup.ts` |
| Follow-up module | Undo client reply (last 5, memory only) | `src/App.tsx`, `src/components/FollowUpPanel.tsx` |
| Follow-up module | Question email and chat worded as a follow-up after a reply | `src/utils/exporters.ts` |
| Deadline planner | Clash check against your own calendar (.ics or .csv, read in the browser only), with a move to the next free working day | `src/utils/calendarImport.ts`, `src/components/ScheduleTab.tsx` |
| Deadline planner | A note per milestone, exported into the calendar event | `src/utils/schedule.ts`, `src/components/ScheduleTab.tsx` |
| Deadline planner | Calendar file options: all-day or timed, reminder time, which milestones get reminders | `src/utils/schedule.ts`, `src/components/ScheduleTab.tsx` |
| Cost-estimator plan | Other costs, a rate per item, a fixed-price option, and a cost breakdown | `src/utils/estimate.ts`, `src/components/EstimateTab.tsx` |
| Cost-estimator plan | Quotation as PDF (printed by the browser; all text escaped) | `src/utils/estimate.ts` (`quotationHtml`), `src/components/EstimateTab.tsx` |

Also fixed while merging: a numbered answer is no longer forced onto the numbered question when it plainly answers a different one (for example, a client who answers out of order).

### Round 2 bugs fixed

| Bug | Fix | Files |
|---|---|---|
| Live AI path untested | Fake-client test seam; 8 tests over the full ladder | `server/gemini.ts`, `tests/modelPath.test.ts` |
| Grounding too strict | Details checked against the quote's whole sentence | `server/verifier.ts` |
| "quick fix", "premium", "world class" read too broadly | Narrower patterns and affected items | `server/vagueTerms.ts` |
| "the login screen" counted as a new feature | Features named with the/our/my/existing are skipped | `server/rules.ts` |
| English only | Six Hinglish rules | `server/vagueTerms.ts` |
| Repeated phrase highlighted once | All whole-word repeats highlighted | `src/components/OriginalRequestPane.tsx` |
| Phones under 10 digits not masked | 7–9 digits masked after a phone word | `src/utils/pii.ts` |
| Free-tier limits caused silent fallbacks | Wait-and-retry once on 429/503; clearer "busy" message; eval waits between requests and records every fallback reason | `server/gemini.ts`, `server.ts`, `scripts/evaluate.ts` |

Tests: 37 → 111. Label agreement (rules only): 97.0% → 97.7%. The first-analysis figures are unchanged by the merge.

---

## Round 2: what changed from the first AI Studio version

Every change below comes from a review of the earlier code (commit `17bc8b0`). Each one is covered by a test or a script in this repository.

## 1. The core promise: nothing invented reaches the brief

| Problem found | Change | Evidence |
|---|---|---|
| The verifier only checked that a quote *exists*, not that it *supports* the claim. A model reply of "Deliver in 5 days" quoting "quickly", or "$2,000 budget" quoting "a modern", became **Confirmed** and entered the brief. | Summaries are grounded: numbers, dates, amounts and new details must appear in the quote (or right next to it). If not, the client's own words are shown and the item becomes Unclear. Budget, deadline and revision items need a quote that looks like one. | `tests/verifier.test.ts` → *invented details never reach the brief*; adversarial run: 0 of 30 requests with an invented detail in the brief |
| Deliverables like "5-page website with blog and contact form" were accepted when they quoted just "website". | Deliverable lines must be supported by their own quote, or they are left out. | same |
| Vague words were flagged but did not affect the checklist ("quickly" stayed a Confirmed deadline). | Each vague-word rule now lists the checklist items it affects; overlapping confirmations become Unclear, and items touched only by vague words show as Unclear instead of Missing. | `server/vagueTerms.ts` (`VAGUE_AFFECTS`) |
| Client questions came straight from the model, ordered by the model's own priority. Off-topic questions ("dark mode?") and questions about confirmed items got through. | Questions are built in code: one per conflict and per open checklist item, ranked by checklist weight, capped at 7. The model may only supply wording for an item that is still open. | `buildQuestions` in `server/verifier.ts` |
| The model's project title was shown unchecked. | Titles with details not in the request are replaced. | test *drops an invented project title* |

## 2. Fallback mode was wrong and limited

| Problem | Change |
|---|---|
| With no AI, every item was marked Missing, even "$400", "5 pages" or "subtitles" stated in the text, while the banner said the result was "accurate". | Fallback now runs the same pipeline with rule detectors for amounts, dates, counts, platforms, named features and content hand-over. Items the rules cannot find stay Missing, and the banner says exactly that. |
| No contradictions in fallback. | Rule-based contradictions (firm vs flexible dates, simple vs feature-heavy, low budget vs premium, two dates, two amounts) run in both modes. |
| "Not automatically extracted while AI is unavailable" repeated on all 10 items. | One banner explains the mode; items say "Not found by the word-list check". |

## 3. Reliability and the model

| Problem | Change |
|---|---|
| Model hard-coded as `gemini-4-hydrogen`, a higher-priced model, with a 25 s timeout. | `GEMINI_MODEL` environment variable, default `gemini-3.5-flash-lite` (low-cost Flash-Lite, as the plan says). Optional `GEMINI_THINKING_LEVEL`. |
| Timeout used `Promise.race`, leaving the request running. | Real cancellation with an `AbortController` passed to the SDK. |
| No backup model although the plan promises one. | Optional OpenAI backup (`OPENAI_API_KEY`). Order: Gemini (retry once on a malformed reply) → OpenAI → rules. |
| `User-Agent: aistudio-build` header. | Removed. |

## 4. Privacy and security

| Problem | Change |
|---|---|
| Indian phone numbers (`+91 98765 43210`, `9876543210`, `080 2345 6789`) were not detected for masking. | New phone detection by digit count (10–13 digits) that leaves budgets, dates and years alone. Tested on 7 formats. |
| Fixed prompt markers: a request containing `<<<CLIENT_REQUEST_END>>>` could pose as the end of the data. | Markers carry a random value per request. |
| No prompt-injection detection or warning. | Instruction-like text is detected, struck through in the request pane, never counted, and a warning is shown. 20/20 crafted attacks blocked (`docs/injection-results.md`). |
| Missing basic security headers. | `X-Content-Type-Options`, `Referrer-Policy`; `x-powered-by` disabled; `Cache-Control: no-store` on analysis results. |

## 5. Repository and running it

| Problem | Change |
|---|---|
| `npm install` failed (esbuild 0.25 conflicted with Vite 8). | Removed unused `esbuild`, `autoprefixer` and `motion`. Clean install works; `npm audit` reports 0 vulnerabilities. |
| AI Studio template README; it told users to put the key in `.env.local`, which `dotenv` does not read. | New README (`.env`), deploy steps for AI Studio/Cloud Run and Render. |
| `npm start` silently ran the development server unless `NODE_ENV` was set. | `npm start` runs `node server.ts --prod`. |
| Package name `react-example`. | `briefready`. |
| No tests, test set, evaluation or docs. | 37 tests (111 after Round 3), 30-request test set, evaluation and injection scripts, and the submission documents in `docs/`. |

## 6. Interface

- **Resolved by you** is its own status, so counts never mix the client's words with your answers. Resolving an item unticks its question.
- The review tabs appear once (the duplicate set in the top bar was removed).
- A project-type hint ("This reads like a Website request. Use the Website checklist") prevents analysing with the wrong checklist.
- A "How these labels were checked" panel shows what the verifier changed (quotes rejected, summaries replaced, items downgraded, vague terms added).
- Info notes ("found by word-list rule") are grey; only real problems are red.
