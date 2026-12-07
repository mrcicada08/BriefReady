# User testing and structured feedback

This page separates what has been **measured** from what the team still has to **run with people**. Please keep it that way in the submission: judges can check every number below by running the scripts.

## 1. Evidence already in the repository (automated, reproducible)

| Test | Command | Result | Report |
|---|---|---|---|
| Automated tests | `npm test` | 37 tests pass | console |
| Accuracy on 30 labelled requests, rules only | `npm run eval` | 0 fabricated Confirmed quotes; vague-term recall 98.3%; Missing found 97.0%; label agreement 97.0% | `docs/evaluation-fallback.md` |
| Same, with a model that invents details on purpose | `npm run eval -- --mode adversarial` | 0 fabricated Confirmed quotes; invented details reached the brief in 0 of 30 requests | `docs/evaluation-adversarial.md` |
| Prompt injection, 20 crafted inputs, model obeys the attacker | `npm run eval:injection` | 20/20 warned, 20/20 blocked | `docs/injection-results.md` |
| Accuracy with the real model | `npm run eval -- --mode live` | **To run by the team** (needs API key) | `docs/evaluation-live.md` |

Two caveats to state honestly:

- The test-set labels are a **first draft by one labeller**. The plan calls for two team members to label each request independently. Do that before quoting numbers as final (see §3), and report agreement.
- The word list and rule detectors were extended after the first evaluation run (for example *catchy*, *world class*, *kind of*, *small job*, *restaurant site*), and 7 labels were corrected where the draft had misread the checklist (listed in `data/testset.json › labelRevisions`). Because rules and labels were adjusted on the same 30 requests, the rules-only figures are optimistic. Treat the live-model run and the five usability sessions as the real test.

## 2. Usability sessions with freelancers (Sprint 4 in the plan): protocol

**Goal.** Can a freelancer go from a real client message to a brief and questions they would actually send, in under 10 minutes including review (target from the plan)?

**Participants.** Five freelancers or small-team members (web, design, video or app), recruited from college clubs, LinkedIn or freelancer groups. Record role and years of experience only, no names.

**Material.** Each participant brings one real client message (they can redact names; the masking button hides emails and phone numbers). Have the three built-in samples as backup.

**Consent script (read aloud).** "We're testing the tool, not you. We'll time two tasks and take notes. Your message is not stored by us; it is sent to Google's AI for analysis unless you'd rather use one of our sample messages. You can stop at any time."

**Tasks.**

1. *Baseline by hand (timed):* "From this message, write a short brief and the questions you'd send the client." Stop at 10 minutes.
2. *With BriefReady (timed):* paste the same message, review, edit as needed, and copy the questions. Stop when they say they'd send it.
3. *Think-aloud prompts* during task 2: "What do you think the amber marks mean?" "Would you send this question as it is?"

**Measure for each session.**

| Measure | How |
|---|---|
| Time by hand vs with tool (min) | Stopwatch |
| Questions they would actually send | Count of ticked questions kept unedited / edited / removed |
| Wrong labels spotted by the participant | Count and note (e.g. "it called X confirmed but the client didn't say that") |
| Missing items the participant agreed were real gaps | Count |
| Ease (1–5): "How easy was it to go from the message to questions?" | Post-task form |
| Trust (1–5): "How much do you trust the Confirmed labels?" | Post-task form |
| Would use again for real clients? (yes / maybe / no) | Post-task form |
| Biggest problem, one thing to change | Open text |

**Post-task form** (paste into Google Forms): the three rating questions above, plus "What did you expect to happen that didn't?", "Which label or question was most useful?", "Anything confusing?".

## 3. Labelling protocol for the test set (two labellers)

1. Labeller A and B each copy `data/testset.json` and, without discussing or looking at the current labels, fill `vague`, `confirmed`, `unclear` and `missing` for every request using the 10 checklist keys (`checklistKeys` at the top of the file).
2. Compare. For each request record agreement on each of the 10 checklist items (Confirmed / Unclear / Missing) as simple % agreement, or Cohen's kappa.
3. Resolve disagreements in a short call; write the final labels back and change `labelStatus` to `"two-labeller-agreed"`.
4. Re-run `npm run eval`, `npm run eval -- --mode adversarial` and `npm run eval -- --mode live`; commit the reports.

## 4. Results (fill in after the sessions)

| # | Role / experience | Time by hand | Time with tool | Questions kept / edited / removed | Wrong labels spotted | Ease 1–5 | Trust 1–5 | Use again? | Main issue | Fixed or logged? |
|---|---|---|---|---|---|---|---|---|---|---|
| P1 | | | | | | | | | | |
| P2 | | | | | | | | | | |
| P3 | | | | | | | | | | |
| P4 | | | | | | | | | | |
| P5 | | | | | | | | | | |

**Summary of findings and changes made:** _(write 3–5 bullets after the sessions)_

If time does not allow five sessions before submission, state how many were run and include the raw notes. The rubric asks for evidence "where reasonably available", and a clearly reported small sample is better than none.
