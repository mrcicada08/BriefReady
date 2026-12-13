# APIs, AI models, datasets, libraries, templates and external services

## AI models

| Model | Role | Configured by |
|---|---|---|
| Google Gemini, default `gemini-3.5-flash-lite` | Primary extraction (structured JSON via `responseSchema`) | `GEMINI_MODEL` |
| OpenAI, default `gpt-5-mini` | Optional backup if Gemini fails | `OPENAI_API_KEY`, `OPENAI_MODEL` |
| None | Fallback: word list, checklist detectors, contradiction rules | automatic |

The model only proposes. Every label is decided by code in `server/verifier.ts`.

## External APIs and services

| Service | Used for | Data sent |
|---|---|---|
| Google Gemini API (`@google/genai` SDK, `generateContent`) | Extraction | The (optionally masked) request and the checklist for its type |
| OpenAI Chat Completions (optional) | Backup extraction | Same |
| Google AI Studio / Cloud Run, or Render | Hosting | Nothing stored by the app |
| GitHub | Source repository | Code only |
| Google Fonts (browser) | Fraunces, Plus Jakarta Sans, IBM Plex Mono | Standard font requests |

No database, analytics or sign-in. Browser APIs: Clipboard, `window.print()`, `localStorage`.

## Internal API

`POST /api/followup`: the client's reply plus the items still open, earlier confirmed facts and the numbered questions that were sent. Returns verified answers, conflicts and new questions. Same rate limit, size cap and fallback as `/api/analyse`.

`GET /api/health/model`: one tiny model call; shows whether the key, model and quota work (no client text is sent).

Calendar export uses no external service: the `.ics` file is built in the browser (RFC 5545). Google Calendar links open Google's own "add event" page.


`POST /api/analyse` (also `/api/analyze`)

```json
{ "requestText": "Build a modern website quickly", "projectType": "website" }
```

Returns a `BriefAnalysisResult` (`src/types/brief.ts`): audit items with quotes and character spans, vague terms, contradictions, brief fields, deliverables, questions, `analysisMode` (`ai` or `fallback`), `injectionSpans`, `notices`, `modelName` and `verification` stats. Errors: `400` empty or over 8,000 characters, `429` rate limited. Model failures never error; they return a fallback result with `fallbackNotice`.

`GET /api/health` → `{ "ok": true, "ai": <model configured> }`

## Data (all in this repository)

| Data | File | Notes |
|---|---|---|
| Scoping checklists | `server/checklists.ts` | 10 items each for website, app, video, other; priority weights; fallback questions |
| Vague-word rules | `server/vagueTerms.ts` | 56 rules with reason, suggested question and affected checklist items |
| Evidence detectors and contradiction rules | `server/rules.ts` | Conservative patterns; evidence is always a substring of the request |
| Test set | `data/testset.json` | 30 requests including one-line, long-email, contact-detail, injection, conflicting-date and near-empty cases. Labels written by  team (see `USER-TESTING.md`). |
| Injection set | `scripts/injection-check.ts` | 20 crafted inputs |
| Samples | `src/data/samples.ts` | 3 requests |

## Libraries

| Library | Version | Purpose |
|---|---|---|
| React / React DOM | 19.3.1 | UI |
| Vite + `@vitejs/plugin-react` | 8.4.1 / 6.3.1 | Front-end build and dev server |
| Tailwind CSS + `@tailwindcss/vite` | 4.3.5 | Styling |
| lucide-react | 0.546.0 | Icons |
| Express | 4.22.3 | API server and static hosting |
| `@google/genai` | 3.7.0 | Gemini SDK |
| Zod | 4.6.7 | Re-validation of model replies |
| dotenv | 17.4.2 | Local environment variables |
| TypeScript | 7.0.2 | Types and checking |
| tsx | 4.23.15 | Dev server and scripts |
| Vitest | 5.1.2 | Tests |

`npm audit`: 0 vulnerabilities.

## Templates

The project started from the Google AI Studio React + Express app template (Vite config and server scaffold). The verification pipeline, rules, checklists, UI and documents were written for BriefReady.
