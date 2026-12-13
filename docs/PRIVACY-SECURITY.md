# Privacy and security: plan commitments and where they are in the code

| Round 1 plan commitment | Status | Where |
|---|---|---|
| No server storage; text processed in memory | Done | `server.ts` has no database or file writes |
| Logs hold only input length and error type | Done | JSON log lines: `inputLength`, `projectType`, `model` or `errorType` |
| One line near the paste box says the text goes to an AI provider | Done | Request pane |
| Paid API tier | **-** | Free-tier key used for the competition demo. Testers were asked to use samples or mask contact details. A paid key would be used for real users. |
| Masking of emails, phones and links, restored in the browser | Done | `src/utils/pii.ts` (Indian + international phone formats), `src/utils/exporters.ts` |
| Budgets not masked | Done | `tests/pii.test.ts` |
| Clear & Reset deletes saved browser data | Done | `handleClearAndReset` in `src/App.tsx` |
| Untrusted input wrapped in delimiters, treated as data | Done | Random-value markers in `server/gemini.ts › buildPrompt` |
| Reply must match the schema | Done | Zod in `server/modelShared.ts`, one retry |
| Injected text cannot add claims | Done | Injection detector + quote verifier; 20/20 attacks blocked (`docs/injection-results.md`) |
| Output rendered as text, never HTML | Done | React text nodes; no `dangerouslySetInnerHTML` |
| API keys only on the server | Done | Read in `server/*.ts` only |
| 8,000-character cap | Done | Browser and server |
| Per-IP rate limit | Done | `server.ts`, `RATE_LIMIT_PER_MINUTE` (default 15) |
| Labels not by colour alone | Done | Labels are written as words |

Extra: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `x-powered-by` disabled, `Cache-Control: no-store` on results.

`

## Round 3 additions

- **Client replies** (follow-up mode) are treated exactly like requests: optional masking in the browser (existing placeholders are reused), random prompt markers, injection detection, the same size cap and rate limit, and no logging of the text.
- **Estimate and schedule** are computed in the browser. Nothing about rates, dates or milestones is sent to our server.
- **Calendar export** builds the `.ics` file in the browser. Google Calendar links send only the milestone title and date, and only when you click one.

