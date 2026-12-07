# Architecture and main technical decisions

## Overview

```mermaid
flowchart LR
  subgraph Browser [React app]
    A[Paste request + pick type] --> B{Contact details?}
    B -- mask --> C["[EMAIL_1] / [PHONE_1] / [LINK_1]"]
    B -- keep --> D
    C --> D[POST /api/analyse]
    R[Restore masked values locally + re-locate highlights] --> UI[Two-pane review<br/>Audit · Brief · Questions]
    UI --> LS[(localStorage)]
    UI --> X[Copy Markdown / text / JSON / email / chat · Print]
  end
  subgraph Server [Express · server.ts]
    D --> RL[Per-IP rate limit · 8,000-char cap]
    RL --> M[Model: Gemini → retry → OpenAI backup<br/>random-marker prompt · real timeout]
    M --> V[Verification pipeline<br/>server/verifier.ts]
    RL -. no model / failure .-> V
    V --> R
  end
```

One function, `buildAnalysis` in `server/verifier.ts`, produces every result. With a model it verifies the model's proposal; without one it runs the same rules on their own.

## The pipeline

| Step | Code | What happens |
|---|---|---|
| 1. Prompt | `gemini.ts › buildPrompt` | System rules + the 10-item checklist for the chosen type + the request between markers that carry a random value per request. |
| 2. Model | `gemini.ts`, `openai.ts`, `modelShared.ts` | Structured JSON; strict Zod re-validation; one retry on a malformed reply; OpenAI backup if configured; timeout cancels the call. Any failure → rules only. |
| 3. Injection | `rules.ts › findInjectionSpans` | Instruction-like text (to the end of its paragraph) is marked; nothing quoted from it counts. |
| 4. Vague words | `verifier.ts › runVagueTermSweep` | Model flags (verified) plus 56 word-list rules; each rule lists the checklist items it leaves unsettled. |
| 5. Conflicts | `rules.ts › ruleContradictions` + model | Both quotes verified; each conflict is tied to a checklist item where possible. |
| 6. Checklist | `verifier.ts › decideChecklistItem` | For each of the 10 items: verify the quote → ground the summary → check relevance → back up with rule detectors → apply vague words and conflicts → otherwise **Missing**. |
| 7. Brief and deliverables | `verifier.ts` | Only Confirmed items fill the brief; everything else reads "To be confirmed". Deliverable lines must be supported by their own quote. |
| 8. Questions | `verifier.ts › buildQuestions` | One per conflict and per open item, ranked by checklist weight, max 7. Model wording used only for open items. |

## Main technical decisions

1. **The model proposes; code decides.** Our Round 1 test showed chatbots invent 5–8 details per brief. Here, a quote must exist *and* support the claim, or the claim is not counted. The adversarial evaluation (a mock model inventing details for all 30 requests) ends with 0 invented details in any brief.
2. **Missing is computed, not generated.** There is no quote for an absence, so a model cannot evidence it. Items are Missing unless verified evidence or vague wording touches them.
3. **Rules in both modes.** Deterministic detectors back up the model and make fallback mode useful, while only ever quoting real text.
4. **Fail soft.** No key, timeout, quota or a bad reply twice still returns a full result, and the UI states which mode ran.
5. **Defence in depth against injection.** Random markers, a prompt that treats the request as data, schema-only replies, detection of instruction-like text, the quote verifier, and React text rendering (no HTML injection).
6. **Privacy by design.** The text exists in memory for one request; logs hold only length, type, model and error type. Masking happens in the browser and the original values never reach the server.
7. **One verification function, many tests.** Because `buildAnalysis` is pure, it is tested directly with crafted model replies, and the evaluation scripts call it with real, mock and no models.

## Known limits

- Rules read English only; Hindi/Hinglish is future scope.
- Rule detectors are conservative and can miss implied requirements, so the request stays on screen.
- The rate limiter is per server instance and resets on restart.
- The live-model accuracy run must be done by the team with an API key (`npm run eval -- --mode live`).
