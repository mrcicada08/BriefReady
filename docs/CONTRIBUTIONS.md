# Team member contributions

 The rows below follow the role allocation in the Round 1 plan (§7) and the parts of the repository each role owns. 

| Member | Roles (from plan) | Contribution to the Round 2 build |
|---|---|---|
| Manav | AI & Backend Engineer; QA & Evaluation | Prompt and JSON schema (`server/gemini.ts`, `server/modelShared.ts`); test set requests and labels (`data/testset.json`); backup model (`server/openai.ts`); quote verifier and grounding (`server/verifier.ts`); injection tests (`scripts/injection-check.ts`);
Round 2 bug fixes and incomplete features; Implementation and Testing of Round 3 improvement features|
| Kshiti | AI & Backend Engineer; Frontend & UX Engineer | Word list and fallback rules (`server/vagueTerms.ts`, `server/rules.ts`); rate limiting and injection defences (`server.ts`, `server/rules.ts`); masking (`src/utils/pii.ts`); click-to-highlight, saved state and copy/print flows; Improvement Feature: Follow up mode (planning, documenation and implementation) |
| Malavika | Product & Research Engineer; QA & Evaluation | Research base and problem evidence; test set requests and labels (`data/testset.json`); evaluation runs and reports (`docs/evaluation-*.md`); user feedback form and results (`docs/USER-TESTING.md`); documentation; Improvement Feature: Deadline planner (planning, documentation and implementation) |
| Jivtesh | Product & Research Engineer; Frontend & UX Engineer | Test-set edge cases (one-line, long email, conflicting dates); review UI: request pane, highlights, brief and checklist editing (`src/components/`); documentation; Improvement Feature: Budget and Effort estimator (planning, documentation and implementation) |


**Use of AI tools.** The first version was generated in Google AI Studio; the Round 2 revisions (verifier, rules, tests, documents) were drafted with an AI coding assistant (Claude). The team reviewed, tested and adapted both. 
