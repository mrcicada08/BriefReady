# User testing and structured feedback

This page has two kinds of evidence: **automated checks** anyone can re-run from this repository, and **feedback from real users** collected with a structured form.

## 1. Automated checks (reproducible)

| Test | Command | Result | Report |
|---|---|---|---|
| Automated tests | `npm test` | 111 tests pass (37 in Round 2) | console |
| Accuracy on 30 labelled requests, rules only | `npm run eval` | 0 fabricated Confirmed quotes; vague-term recall 98.3%; Missing found 99.4%; label agreement 97.7% | `docs/evaluation-fallback.md` |
| Same, with a model that invents details on purpose | `npm run eval -- --mode adversarial` | 0 fabricated Confirmed quotes; invented details reached the brief in 0 of 30 requests | `docs/evaluation-adversarial.md` |
| Prompt injection, 20 crafted inputs, model obeys the attacker | `npm run eval:injection` | 20/20 warned, 20/20 blocked | `docs/injection-results.md` |
| Accuracy with the real model | `npm run eval -- --mode live` | _Optional: run with an API key if time allows_ | `docs/evaluation-live.md` |

**Round 3 note:** the live run on GitHub from Round 2 shows 0 of 30 requests reaching the model; all fell back to the rules, with no reason recorded. The evaluation now records the reason for every fallback and waits between requests; re-run it with a working key.

Two limits, stated honestly:

- The test-set labels were written by **one team member**, and cross-checked by a **second labeller**.
- The word list and rule detectors were extended after the first evaluation run (for example *catchy*, *world class*, *kind of*, *small job*, *restaurant site*), and 7 labels were corrected where the draft had misread the checklist (listed in `data/testset.json › labelRevisions`). Because rules and labels were adjusted on the same 30 requests, the rules-only figures are optimistic. The user feedback below is the test on unseen, real messages.

## 2. User feedback

### How the feedback from Round 2 shaped Round 3

| What we heard | What we built |
|---|---|
| The ready-to-send questions were the most useful part (5 of 10 would send them as is) | Follow-up mode: the client's answer updates the brief instead of starting again |
| 4 of 10 said "maybe" to real use. The step after the questions is a quote, which the brief alone does not give | Estimate tab: a price range from the confirmed scope, copyable into a quote or downloadable as a PDF quotation |
| Deadlines are tracked in calendars, not in another tool | Schedule tab with a calendar file and Google Calendar links, checked against the freelancer's own calendar for clashes |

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



**Participants:** 10 people ; 6 used a real client message, 4 used a sample.

| Measure | Result |
|---|---|
|	Ease (1–5)| average 4.3 |
|	 Trust in Confirmed labels (1–5)| average 4.4 |
|	Would send the questions| 5 as they are, 5 after small edits, 0 no |
|	Would use for real work | 6 yes, 4 maybe, 0 no |


**What people said** (2–3 short quotes from the answers):

> "Everything was already in-built, including the reply mail to client."
> "	Printable draft with deliverables and ready to use client messages"
> "The Ready-to-copy preview below the list updates live as you tick or untick questions."


![Feedback form summary](feedback-summary.png)



