# BriefReady: Round 2 submission (The Build)

## Submission checklist

| Required item | Where |
|---|---|
| Functional product / MVP | This repository. Runs with `npm run dev`, with or without an API key |
| Judge-accessible source repository | https://github.com/mrcicada08/BriefReady |
| Deployed link | https://briefready-nch2.onrender.com/. Steps: README → *Deploy* |
| Architecture and main technical decisions | [`ARCHITECTURE.md`](ARCHITECTURE.md) |
| APIs, AI models, datasets, libraries, templates, external services | [`TECH-STACK.md`](TECH-STACK.md) |
| Evidence of user testing or structured feedback | [`USER-TESTING.md`](USER-TESTING.md): feedback-form results from freelancers, plus automated test, evaluation and injection reports |
| Each team member's contribution | [`CONTRIBUTIONS.md`](CONTRIBUTIONS.md) |
| Demo walk-through | [`DEMO-SCRIPT.md`](DEMO-SCRIPT.md) |



### Core workflow runs end to end

Paste → (mask) → analyse → verify → review → resolve/edit → copy or print, exactly as plan describes, in both AI mode and no-AI mode.

| Plan step | Where |
|---|---|
| 1. Paste up to 8,000 characters or load a sample; offer to mask emails and phones | Request pane; `src/utils/pii.ts` |
| 2. Analyse with a fixed JSON schema | `server/gemini.ts` |
| 3. Verify every quote in code; downgrade unfound quotes; word-list sweep | `server/verifier.ts`; `tests/verifier.test.ts` |
| 4. Two panes, green/amber highlights, three tabs, counts, questions High/Medium/Low capped at 7 | `src/App.tsx`, `src/components/` |
| 5. Edit lines, add/remove checklist items, resolve open items with the client's answer ("Resolved by you") | Scope audit and Brief tabs |
| 6. Copy as Markdown/plain text/JSON, questions as email or chat, print to PDF; nothing sent automatically | Export modal, Questions tab |

### Technical depth and reliability

- **Labels decided in code.** Quotes must exist and support the claim ; vague words downgrade confirmations; Missing comes from the fixed checklist; questions are built in code.
- **Reliability ladder.** Zod re-validation → one retry → OpenAI backup → rules-only fallback, with a timeout that really cancels the call.
- **Security.** Random prompt markers, injection detection and warning, schema-only output, text-only rendering, per-IP rate limit, 8,000-character cap, keys on the server only.
- **Measured.** 37 automated tests at Round 2 (81 at Round 3); on the 30-request set, 0 fabricated quotes shown as Confirmed in both the rules-only and adversarial runs, and 0 requests where an invented detail reached the brief; 20/20 injection attacks blocked.

### Progress against the plan

| Sprint (plan) | Status |
|---|---|
| 1. Discovery & spec: JSON schema, checklists, word list, wireframe, 30-request test set | **Done** (labels by 2 team member). Survey (25+) and 6 interviews: **Done** |
| 2. Extraction core: `/api/analyse`, prompt, Zod, quote verifier, fallback mode, automated test script | **Done.** "Done when no unverified quote is shown as Confirmed across all 30 test requests": **met** (0 in rules-only and adversarial runs) |
| 3. Review UI: two panes, highlights, three tabs, editable brief and checklist, question picker, copy and print, localStorage | **Done.** "Full paste-to-copy flow on three samples": **met** |
| 4. QA & launch: 20 injection inputs, masking, usability test with 5 freelancers, mobile layout, deployment, demo | Injection (20/20), masking (incl. Indian numbers) and mobile **done**; deployment: **done** ; user testing: run as a structured feedback form with freelancers (see USER-TESTING §2) |

Accuracy targets from plan:

| Target | Rules-only run | Live-model run |
|---|---|---|
| 0 fabricated quotes shown as Confirmed | 0 of 83 | _run `npm run eval -- --mode live`_ |
| ≥ 90% recall on vague terms | 98.3% (rules tuned on the same set, see USER-TESTING §1) | |
| ≥ 80% of hand-labelled Missing items found | 97.0% | |

What changed since the first version is listed in [`CHANGES.md`](CHANGES.md).

### The three improvements

**1.Budget and effort estimator**
Once the brief is reviewed, the freelancer turns it into a quote. Each confirmed deliverable gets an hours range (BriefReady suggests starting ranges per project type, clearly labelled as the freelancer's estimate); the freelancer adds their rate, and BriefReady adds a risk buffer for every Unclear or Missing item. The result is a low–high cost and time range, compared against the client's stated budget, e.g. "the client's ₹15,000 covers about 60% of your low estimate". It can be copied into a quote. For the user, this closes the gap between "what is the client asking?" and "what should I charge?", with evidence for negotiating. Estimates are always tagged as the freelancer's, never shown as the client's words.

**2. Follow-up mode** 
The freelancer pastes the client's reply to our questions. BriefReady matches each answer to the open items and moves them from Missing or Unclear to Confirmed, quoting the reply as evidence with the same verification rules. It updates the brief, flags any new conflict with the original request, and drafts follow-up questions only for what is still open. For the user, BriefReady covers the whole scoping conversation (request → questions → reply → final brief) instead of stopping after the first message, and every final line is traceable to something the client wrote.

**3. Deadline planner with calendar export**
From the confirmed deadline, review rounds and effort estimate, BriefReady proposes milestones (start, first draft, each review round, final handover), which the freelancer can adjust. All milestones can be exported as an .ics file that opens in Google, Apple or Outlook calendar, with no sign-in needed and nothing stored on our server. For the user, this answers "can I actually take this on, and when will each part be due?" before they commit.

The Round 1 plan listed three "if time allows" improvements. All three are in the build:

1. **Click-to-highlight** between the audit and the original text, in both directions.
2. **Contradiction check.** Conflicting phrases are shown side by side as Unclear and become the first client question. Found by the model and by rules (firm vs flexible dates, simple vs feature-heavy, low budget vs premium, two different dates or amounts).
3. **Email / chat format toggle** for the questions, and **three built-in sample requests**.



### Usability so far

- Plain labels written as words (Confirmed, Unclear, Missing, Resolved by you), not colour alone.
- A project-type suggestion stops users analysing with the wrong checklist.
- Resolving an item unticks its question; edits are saved in the browser; Clear & Reset deletes everything.
- A short "How these labels were checked" panel explains what the verifier changed.
- User feedback from freelancers: see USER-TESTING §2.
