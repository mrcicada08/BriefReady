# Privacy and security: plan commitments and where they are in the code

| Round 1 plan commitment | Status | Where |
|---|---|---|
| No server storage; text processed in memory | Done | `server.ts` has no database or file writes |
| Logs hold only input length and error type | Done | JSON log lines: `inputLength`, `projectType`, `model` or `errorType` |
| One line near the paste box says the text goes to an AI provider | Done | Request pane |
| Paid API tier | **Team action** | Use a key from a billing-enabled Google Cloud project |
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

Extra: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `x-powered-by` disabled, `Cache-Control: no-store` on results. The Round 1 plan PDF that was publicly served from `public/assets/aistudio/` has been removed.

`X-Frame-Options` is deliberately not set, because Google AI Studio shows the app inside a frame.
