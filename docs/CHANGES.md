# What changed from the first AI Studio version

Every change below comes from a review of the earlier code (commit `17bc8b0`). Each one is covered by a test or a script in this repository.

## 1. The core promise: nothing invented reaches the brief

| Problem found | Change | Evidence |
|---|---|---|
| The verifier only checked that a quote *exists*, not that it *supports* the claim. A model reply of "Deliver in 5 days" quoting "quickly", or "$2,000 budget" quoting "a modern", became **Confirmed** and entered the brief. | Summaries are grounded: numbers, dates, amounts and new details must appear in the quote (or right next to it). If not, the client's own words are shown and the item becomes Unclear. Budget, deadline and revision items need a quote that looks like one. | `tests/verifier.test.ts` → *invented details never reach the brief*; adversarial run: 0 of 30 requests with an invented detail in the brief |
| Deliverables like "5-page website with blog and contact form" were accepted when they quoted just "website". | Deliverable lines must be supported by their own quote, or they are left out. | same |
| Vague words were flagged but did not affect the checklist ("quickly" stayed a Confirmed deadline). | Each vague-word rule now lists the checklist items it affects; overlapping confirmations become Unclear, and items touched only by vague words show as Unclear instead of Missing. | `server/vagueTerms.ts` (`VAGUE_AFFECTS`) |
| Client questions came straight from the model, ordered by the model's own priority. Off-topic questions ("dark mode?") and questions about confirmed items got through. | Questions are built in code: one per conflict and per open checklist item, ranked by checklist weight, capped at 7. The model may only supply wording for an item that is still open. | `buildQuestions` in `server/verifier.ts` |
| The model's project title was shown unchecked. | Titles with details not in the request are replaced. | test *drops an invented project title* |

## 2. Fallback mode was wrong, not just limited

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
| The Round 1 plan PDF and an image were publicly downloadable from `public/assets/aistudio/`. | Removed. |
| Missing basic security headers. | `X-Content-Type-Options`, `Referrer-Policy`; `x-powered-by` disabled; `Cache-Control: no-store` on analysis results. |

## 5. Repository and running it

| Problem | Change |
|---|---|
| `npm install` failed (esbuild 0.25 conflicted with Vite 8). | Removed unused `esbuild`, `autoprefixer` and `motion`. Clean install works; `npm audit` reports 0 vulnerabilities. |
| AI Studio template README; it told users to put the key in `.env.local`, which `dotenv` does not read. | New README (`.env`), deploy steps for AI Studio/Cloud Run and Render. |
| `npm start` silently ran the development server unless `NODE_ENV` was set. | `npm start` runs `node server.ts --prod`. |
| Package name `react-example`. | `briefready`. |
| No tests, test set, evaluation or docs. | 37 tests, 30-request test set, evaluation and injection scripts, and the submission documents in `docs/`. |

## 6. Interface

- **Resolved by you** is its own status, so counts never mix the client's words with your answers. Resolving an item unticks its question.
- The review tabs appear once (the duplicate set in the top bar was removed).
- A project-type hint ("This reads like a Website request. Use the Website checklist") prevents analysing with the wrong checklist.
- A "How these labels were checked" panel shows what the verifier changed (quotes rejected, summaries replaced, items downgraded, vague terms added).
- Info notes ("found by word-list rule") are grey; only real problems are red.
