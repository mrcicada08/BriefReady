# BriefReady evaluation: fallback mode

Run on 2026-12-06 over 30 requests in `data/testset.json`.
Label status: **draft-single-labeller** (see the note in that file).

Rules only (word list, checklist detectors, contradiction rules), no model. This is the floor the app falls back to.

## Targets from the Round 1 plan

| Measure | Target | Result |
|---|---|---|
| Fabricated quotes shown as Confirmed | 0 | **0** of 83 confirmed items |
| Vague-term recall | ≥ 90% | **98.3%** (59/60) |
| Hand-labelled Missing items found as Missing | ≥ 80% | **97.0%** (164/169) |

## Other measures

| Measure | Result |
|---|---|
| Missing items not wrongly shown as Confirmed | 98.8% (167/169) |
| Hand-labelled Confirmed items found as Confirmed | 100.0% (78/78) |
| Exact label agreement (Confirmed / Unclear / Missing) | 97.0% (291/300) |
| Model quotes rejected by the verifier | 0 |

## Per request

C/U/M = confirmed / unclear / missing checklist items.

| id | type | C/U/M | fabricated | vague found | differences from labels |
|---|---|---|---|---|---|
| t01 | website | 1/2/7 | 0 | 2/2 | – |
| t02 | website | 2/3/5 | 0 | 2/2 | – |
| t03 | website | 2/1/7 | 0 | 1/1 | – |
| t04 | video | 1/1/8 | 0 | 2/2 | – |
| t05 | app | 1/3/6 | 0 | 2/2 | – |
| t06 | website | 7/0/3 | 0 | 0/0 | – |
| t07 | website | 1/2/7 | 0 | 2/2 | – |
| t08 | website | 2/2/6 | 0 | 4/4 | – |
| t09 | website | 3/1/6 | 0 | 1/1 | – |
| t10 | website | 1/3/6 | 0 | 4/4 | deadline: expected missing, got unclear |
| t11 | website | 4/4/2 | 0 | 5/5 | – |
| t12 | website | 2/2/6 | 0 | 3/3 | – |
| t13 | website | 6/1/3 | 0 | 1/1 | – |
| t14 | website | 1/0/9 | 0 | 0/0 | – |
| t15 | app | 6/0/4 | 0 | 0/0 | – |
| t16 | app | 1/3/6 | 0 | 4/4 | – |
| t17 | app | 4/2/4 | 0 | 3/3 | – |
| t18 | app | 2/3/5 | 0 | 3/3 | – |
| t19 | app | 3/3/4 | 0 | 2/3 | vague “long” not flagged; deliverable: expected missing, got confirmed; key_features: expected missing, got confirmed |
| t20 | app | 7/0/3 | 0 | 0/0 | – |
| t21 | video | 4/2/4 | 0 | 2/2 | – |
| t22 | video | 1/3/6 | 0 | 4/4 | budget: expected missing, got unclear |
| t23 | video | 5/2/3 | 0 | 1/1 | – |
| t24 | video | 4/0/6 | 0 | 0/0 | – |
| t25 | video | 1/2/7 | 0 | 3/3 | – |
| t26 | other | 3/1/6 | 0 | 2/2 | – |
| t27 | other | 4/1/5 | 0 | 1/1 | – |
| t28 | other | 1/1/8 | 0 | 3/3 | – |
| t29 | other | 2/3/5 | 0 | 1/1 | definition_of_done: expected missing, got unclear |
| t30 | other | 1/1/8 | 0 | 1/1 | – |
