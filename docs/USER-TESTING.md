# User testing and structured feedback

This page has two kinds of evidence: **automated checks** anyone can re-run from this repository, and **feedback from real users** collected with a structured form.

## 1. Automated checks (reproducible)

| Test | Command | Result | Report |
|---|---|---|---|
| Automated tests | `npm test` | 37 tests pass | console |
| Accuracy on 30 labelled requests, rules only | `npm run eval` | 0 fabricated Confirmed quotes; vague-term recall 98.3%; Missing found 97.0%; label agreement 97.0% | `docs/evaluation-fallback.md` |
| Same, with a model that invents details on purpose | `npm run eval -- --mode adversarial` | 0 fabricated Confirmed quotes; invented details reached the brief in 0 of 30 requests | `docs/evaluation-adversarial.md` |
| Prompt injection, 20 crafted inputs, model obeys the attacker | `npm run eval:injection` | 20/20 warned, 20/20 blocked | `docs/injection-results.md` |
| Accuracy with the real model | `npm run eval -- --mode live` | _Optional: run with an API key if time allows_ | `docs/evaluation-live.md` |

Two limits, stated honestly:

- The test-set labels were written by **one team member**, not cross-checked by a second labeller.
- The word list and rule detectors were extended after the first evaluation run (for example *catchy*, *world class*, *kind of*, *small job*, *restaurant site*), and 7 labels were corrected where the draft had misread the checklist (listed in `data/testset.json › labelRevisions`). Because rules and labels were adjusted on the same 30 requests, the rules-only figures are optimistic. The user feedback below is the test on unseen, real messages.

## 2. User feedback

### Method

We shared the live app and a 9-question Google Form with freelancers and student creators. Each person tested BriefReady on their own for about 5 minutes, using a real client message they had received (with the *Mask before sending* option for contact details) or one of the built-in samples, and then filled in the form.

Form questions:

1. What kind of client work do you do? *(Web, App, Video, Design, Writing, Other)*
2. Did you test with a real client message or a sample? *(Real / Sample)*
3. How easy was it to go from the message to questions you could send? *(1–5)*
4. How much do you trust the "Confirmed" labels? *(1–5)*
5. Did BriefReady mark anything wrongly? If yes, what?
6. Would you send the suggested questions to a client? *(As they are / After small edits / No)*
7. Would you use this for real client work? *(Yes / Maybe / No)*
8. What was the most useful part?
9. What was confusing, or what would you change?

### Results

_Fill in from the form's Responses tab._

**Participants:** N people (for example: 2 web, 2 video, 1 design); N used a real client message, N used a sample.

| Measure | Result |
|---|---|
| Ease, message to questions (1–5) | average X |
| Trust in Confirmed labels (1–5) | average X |
| Would send the questions | X as they are · X after small edits · X no |
| Would use for real client work | X yes · X maybe · X no |
| Reported wrong labels | X (listed below) |

**What people said** (2–3 short quotes from the answers):

> "…"

> "…"

**What we changed or logged:**

| Feedback | Action |
|---|---|
| _e.g. "Didn't notice the conflict card"_ | _Fixed: … / Logged as future work_ |

![Feedback form summary](feedback-summary.png)

_Upload a screenshot of the form's summary charts as `docs/feedback-summary.png`. The raw responses are kept in the team's Google Sheet and can be shared with the organisers on request._
