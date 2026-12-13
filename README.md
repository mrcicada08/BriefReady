# BriefReady

Paste one client request. BriefReady shows what the request **confirms**, what is **unclear** and what is **missing**, quotes the client's own words as evidence for every point, and drafts up to seven ranked questions to send back before you quote.

> Round 3 build. Start with [`docs/ROUND3-SUBMISSION.md`](docs/ROUND3-SUBMISSION.md): it maps each Round 3 criterion to evidence in this repository. What is still open is in [`docs/ROADMAP.md`](docs/ROADMAP.md).

**Live demo:** https://briefready-nch2.onrender.com/ · **Repository:** https://github.com/mrcicada08/BriefReady

## How it works

1. **Paste** a request (up to 8,000 characters), or load one of three samples. Pick the project type (website, app, video, other); BriefReady suggests one from the wording. Emails, phone numbers (Indian and international formats) and links can be masked before anything leaves the browser.
2. **Analyse.** The server sends the text to Gemini with a fixed JSON schema, wrapped in markers that change on every request so the text cannot pose as instructions.
3. **Verify in code.** The model only proposes. Server code decides every label:
   - every quote must appear in the request (ignoring case, spacing and quote style), or the item is not counted;
   - a summary that adds numbers, dates or details its quote does not contain is replaced by the client's own words and the item becomes Unclear;
   - a "confirmed" budget, deadline or revision count must actually look like one;
   - vague wording ("quickly", "modern", "nothing fancy") turns a confirmation into Unclear;
   - conflicts ("by Friday" vs "no rush", "$300" vs "$600") are found by rules as well as by the model;
   - text that reads like instructions to an AI is struck through and never counted;
   - **Missing** comes from a fixed checklist per project type, never from the model;
   - client questions are built in code, one per open item, ranked by checklist weight, capped at seven.
4. **Review** in two panes: the original request with highlights on the left; Scope audit, Brief & checklist and Client questions on the right.
5. **Resolve and edit.** Type the client's answer into any open item. It is labelled **Resolved by you**, never counted as the client's words, and its question is unticked automatically.
6. **Copy** the brief (Markdown, plain text, JSON), the questions (email or short chat), or print to PDF. Nothing is sent automatically.
7. **Client replied?** Paste their answer under *Client Questions*. The reply is checked the same way as the request.
   - Answered items move to Confirmed, quoting the reply.
   - Hedged answers ("around ₹18,000, maybe") stay Unclear. Your own questions quoted back in the reply don't count.
   - A changed budget, date, number of rounds or page count is flagged, whether it changed since the first message or between two replies.
   - An earlier conflict that the reply answers is marked as settled.
   - New questions cover only what is still open.
   - **Undo client reply** takes the latest reply back.
8. **Estimate.** Every number is labelled as *your* estimate.
   - Hours per confirmed item, taken from the client's own words (e.g. "5 pages").
   - Your rate (or a rate per item), or one fixed price.
   - Other costs such as hosting, and a buffer for what is still open.
   - A comparison with the client's budget.
   - Copy it into a quote, or download a one-page **quotation as PDF**.
9. **Schedule.** No sign-in; nothing stored on the server.
   - Milestones from the deadline, review rounds and your estimate. Move any date, add a note to any milestone, and see whether the plan fits.
   - Add an export of your own calendar to flag milestones that clash with busy days. It's read in the browser only.
   - Download a calendar file (.ics) for Google, Apple or Outlook, with all-day or timed events and your choice of reminder, or add single milestones to Google Calendar.

If no model is available (no key, timeout, quota, bad reply twice), the same rules still run: amounts, dates, page counts, named features and vague words are still found and quoted, and the screen says plainly which mode ran.

## Run locally

Requires **Node.js 22.18 or newer** (it runs the TypeScript server directly).

```bash
npm install
cp .env.example .env          # add GEMINI_API_KEY (paid-tier key)
npm run dev                   # http://localhost:3000
```

Without a key the app still works end to end in word-list mode.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` then `npm start` | Production build and server |
| `npm test` | 111 automated tests (verifier, model path, follow-up, estimate, schedule, calendar import, masking, API, injection) |
| `npm run eval` | Accuracy on the 30-request test set, rules only → `docs/evaluation-fallback.md` |
| `npm run eval -- --mode adversarial` | Same, with a mock model that invents details → `docs/evaluation-adversarial.md` |
| `npm run eval -- --mode live` | Same, with the real model (needs a key) → `docs/evaluation-live.md` |
| `npm run eval:injection` | 20 crafted prompt-injection inputs → `docs/injection-results.md` |
| `npm run lint` | Type check |

## Configuration (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | – | Gemini key. Use a billing-enabled project: free-tier prompts may be used by Google to improve its products. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Any Gemini model id. Change it here, not in code. |
| `GEMINI_THINKING_LEVEL` | empty | Optional `LOW` or `MINIMAL` for faster replies on thinking models. |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | –, `gpt-5-mini` | Optional backup model, used only if Gemini fails. |
| `MODEL_TIMEOUT_MS` | `25000` | Model timeout; the request is actually cancelled. |
| `RATE_LIMIT_PER_MINUTE` | `15` | Analysis and follow-up requests per IP per minute. |

## Deploy

This is an Express server that also serves the built React app, so it needs a Node host (not static hosting).

**Render (free web service)**
1. New → Web Service → connect the GitHub repository.
2. Runtime: Node. Build command: `npm install && npm run build`. Start command: `npm start`.
3. Environment: add `GEMINI_API_KEY`, `GEMINI_MODEL`, and `NODE_VERSION=22`.
4. After deploying, open `https://<your-app>/api/health`. It should return `{"ok":true,"ai":true}`.
5. Then open `https://<your-app>/api/health/model`. It makes one tiny model call and shows whether the key, model name and quota work, and if not, why.

Free instances sleep when idle; open the link a minute before the demo.

## Repository map

```
server.ts                Express app: rate limit, /api/analyse, /api/followup, /api/health, serves the UI
server/
  gemini.ts              Prompt (random markers), Gemini call with real timeout, backup model
  openai.ts              Optional OpenAI backup
  followup.ts            Follow-up mode: reads a client reply, verifies answers, finds new conflicts
  modelShared.ts         Strict Zod schema and parsing shared by providers
  verifier.ts            Verification pipeline: decides every label, builds brief and questions
  rules.ts               Evidence detectors, relevance checks, contradiction rules, injection detector
  checklists.ts          10-item scoping checklists for website, app, video, other
  vagueTerms.ts          56 vague-word rules with reasons, questions and affected items
src/                     React UI (Vite + Tailwind)
  utils/pii.ts           Masking of emails, phones (Indian + international) and links
  utils/projectType.ts   Project-type suggestion
  utils/followup.ts      Merges a verified client reply into the brief
  utils/estimate.ts      Effort and cost estimate
  utils/schedule.ts      Milestone planner and .ics calendar export
  utils/calendarImport.ts  Reads your own calendar (.ics/.csv) in the browser for the clash check
data/testset.json        30 labelled requests (labels are a first draft; see the file)
scripts/                 Evaluation and injection-check scripts
tests/                   Vitest suites and mock models
docs/                    Submission documents and results
```

## Documentation

- [Round 3 submission guide](docs/ROUND3-SUBMISSION.md)
- [Roadmap](docs/ROADMAP.md)
- [Round 2 submission guide](docs/ROUND2-SUBMISSION.md)
- [What changed in this version](docs/CHANGES.md)
- [Architecture and technical decisions](docs/ARCHITECTURE.md)
- [APIs, models, data, libraries and services](docs/TECH-STACK.md)
- [Privacy and security](docs/PRIVACY-SECURITY.md)
- [User testing: evidence and protocol](docs/USER-TESTING.md)
- [Team contributions](docs/CONTRIBUTIONS.md)
- [Demo script](docs/DEMO-SCRIPT.md)
