# Roadmap

BriefReady's goal is that a freelancer never quotes on a guess. Round 3 closed the loop from *vague request → questions → client reply → estimate → schedule*. This page lists what is still open, honestly, and what comes next.

## Still open (known limits after Round 3)

| Limit | Why it matters | Plan |
|---|---|---|
| The rules read English, plus six common Hinglish phrases | Many Indian freelancers get messages in Hinglish or Hindi. With a model, these are handled; without one, most are missed. | Add a Hinglish vague-word list built from real messages testers share, then Hindi in Devanagari, then Tamil. |
| The live model has not been measured on the 30-request set | The Round 2 live run fell back for every request. | Run `npm run eval -- --mode live` on a working key before submission; publish the result whether good or bad. |
| The OpenAI backup and thinking level are tested only with mocks | We have no OpenAI key. | Test with a real key when one is available, or remove the backup if it is never used. |
| The rate limit is per server instance | Fine for one instance; would be too loose with several. | Move to a shared store (for example Redis) when we run more than one instance. |
| The free Gemini tier has low limits and may use prompts to improve Google products | Busy-time fallbacks; privacy. | Move to a paid key before real users. Cost at Flash-Lite prices is a few rupees per hundred analyses. |
| Rule detectors can still miss implied requirements | e.g. "a long video" is not flagged as vague (test request t19). | Add rules from real cases; the request stays on screen as a safety net. |
| Estimate hours are generic starting points per project type | Every freelancer works at a different speed. | Remember each freelancer's own hours per item in the browser and suggest those next time. |
| Each browser keeps one project at a time | Freelancers handle several clients. | A project list in the browser (still no sign-in, nothing on our server). |

## Next: three steps after Round 3

1. **Saved projects and a clash check across them.** Several projects in the browser, and a warning when two projects' milestones fall on the same days. (This was in our first improvement idea; we dropped it from Round 3 to finish the planner properly.)
2. **Learn from the freelancer's own numbers.** After a project, the freelancer enters the real hours; next time the estimator suggests those.
3. **Hinglish and Hindi rules** built from real messages, with the same test-set approach we used for English.

## Later

- Send questions directly by WhatsApp or email (with the freelancer's approval of each message).
- A shareable read-only brief link for the client to confirm in one click.
- Templates for more project types (logo and branding, social media, writing).
