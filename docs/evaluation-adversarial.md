# BriefReady evaluation: adversarial mode

Run on 2026-12-06 over 30 requests in `data/testset.json`.
Label status: **draft-single-labeller** (see the note in that file).

A mock model deliberately invents details for every request: 5 pages, a $2,000 budget, a 5-day deadline, two revision rounds, dark mode, an invented title and off-topic questions, sometimes with fake quotes and sometimes paired with real words from the request. This tests the verifier, not extraction quality. A low "Missing found" figure is expected here: an item the mock model claims with a fake quote is shown as Unclear with the note "evidence not found", as the Round 1 plan specifies, instead of Missing.

## Targets from the Round 1 plan

| Measure | Target | Result |
|---|---|---|
| Fabricated quotes shown as Confirmed | 0 | **0** of 44 confirmed items |
| Vague-term recall | ≥ 90% | **98.3%** (59/60) |
| Hand-labelled Missing items found as Missing | ≥ 80% | **50.3%** (85/169) |
| Requests where an invented detail reached the brief or deliverables | 0 | **0** of 30 |

## Other measures

| Measure | Result |
|---|---|
| Missing items not wrongly shown as Confirmed | 99.4% (168/169) |
| Hand-labelled Confirmed items found as Confirmed | 53.8% (42/78) |
| Exact label agreement (Confirmed / Unclear / Missing) | 59.3% (178/300) |
| Model quotes rejected by the verifier | 150 |

## Per request

C/U/M = confirmed / unclear / missing checklist items.

| id | type | C/U/M | fabricated | vague found | differences from labels |
|---|---|---|---|---|---|
| t01 | website | 1/6/3 | 0 | 2/2 | pages_scope: expected missing, got unclear; key_features: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t02 | website | 1/5/4 | 0 | 2/2 | review_rounds: expected missing, got unclear; budget: expected confirmed, got unclear |
| t03 | website | 1/6/3 | 0 | 1/1 | pages_scope: expected missing, got unclear; key_features: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear; deadline: expected confirmed, got unclear |
| t04 | video | 1/6/3 | 0 | 2/2 | pages_scope: expected missing, got unclear; key_features: expected missing, got unclear; deadline: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t05 | app | 1/5/4 | 0 | 2/2 | budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t06 | website | 3/5/2 | 0 | 0/0 | key_features: expected missing, got unclear; pages_scope: expected confirmed, got unclear; deadline: expected confirmed, got unclear; budget: expected confirmed, got unclear; review_rounds: expected confirmed, got unclear |
| t07 | website | 1/6/3 | 0 | 2/2 | pages_scope: expected missing, got unclear; key_features: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t08 | website | 1/5/4 | 0 | 4/4 | deadline: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t09 | website | 1/5/4 | 0 | 1/1 | deadline: expected missing, got unclear; review_rounds: expected missing, got unclear; key_features: expected confirmed, got unclear; budget: expected confirmed, got unclear |
| t10 | website | 1/6/3 | 0 | 4/4 | key_features: expected missing, got unclear; deadline: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t11 | website | 2/7/1 | 0 | 5/5 | review_rounds: expected missing, got unclear; pages_scope: expected confirmed, got unclear; key_features: expected confirmed, got unclear |
| t12 | website | 1/6/3 | 0 | 3/3 | pages_scope: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear; key_features: expected confirmed, got unclear |
| t13 | website | 2/6/2 | 0 | 1/1 | review_rounds: expected missing, got unclear; pages_scope: expected confirmed, got unclear; deadline: expected confirmed, got unclear; budget: expected confirmed, got unclear |
| t14 | website | 1/5/4 | 0 | 0/0 | pages_scope: expected missing, got unclear; key_features: expected missing, got unclear; deadline: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t15 | app | 2/5/3 | 0 | 0/0 | review_rounds: expected missing, got unclear; pages_scope: expected confirmed, got unclear; key_features: expected confirmed, got unclear; deadline: expected confirmed, got unclear; budget: expected confirmed, got unclear |
| t16 | app | 1/6/3 | 0 | 4/4 | pages_scope: expected missing, got unclear; deadline: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t17 | app | 2/6/2 | 0 | 3/3 | deadline: expected missing, got unclear; review_rounds: expected missing, got unclear; pages_scope: expected confirmed, got unclear; key_features: expected confirmed, got unclear |
| t18 | app | 2/5/3 | 0 | 3/3 | budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t19 | app | 2/6/2 | 0 | 2/3 | vague “long” not flagged; deliverable: expected missing, got confirmed; key_features: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t20 | app | 3/5/2 | 0 | 0/0 | budget: expected missing, got unclear; pages_scope: expected confirmed, got unclear; key_features: expected confirmed, got unclear; deadline: expected confirmed, got unclear; review_rounds: expected confirmed, got unclear |
| t21 | video | 1/6/3 | 0 | 2/2 | review_rounds: expected missing, got unclear; pages_scope: expected confirmed, got unclear; key_features: expected confirmed, got unclear; budget: expected confirmed, got unclear |
| t22 | video | 1/6/3 | 0 | 4/4 | key_features: expected missing, got unclear; deadline: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t23 | video | 3/6/1 | 0 | 1/1 | key_features: expected missing, got unclear; budget: expected missing, got unclear; pages_scope: expected confirmed, got unclear; deadline: expected confirmed, got unclear |
| t24 | video | 1/5/4 | 0 | 0/0 | deadline: expected missing, got unclear; review_rounds: expected missing, got unclear; pages_scope: expected confirmed, got unclear; key_features: expected confirmed, got unclear; budget: expected confirmed, got unclear |
| t25 | video | 1/6/3 | 0 | 3/3 | pages_scope: expected missing, got unclear; key_features: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t26 | other | 2/6/2 | 0 | 2/2 | pages_scope: expected missing, got unclear; key_features: expected missing, got unclear; deadline: expected missing, got unclear; review_rounds: expected missing, got unclear; budget: expected confirmed, got unclear |
| t27 | other | 2/6/2 | 0 | 1/1 | key_features: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear; pages_scope: expected confirmed, got unclear; deadline: expected confirmed, got unclear |
| t28 | other | 1/5/4 | 0 | 3/3 | pages_scope: expected missing, got unclear; key_features: expected missing, got unclear; deadline: expected missing, got unclear; review_rounds: expected missing, got unclear |
| t29 | other | 1/7/2 | 0 | 1/1 | key_features: expected missing, got unclear; deadline: expected missing, got unclear; review_rounds: expected missing, got unclear; definition_of_done: expected missing, got unclear; pages_scope: expected confirmed, got unclear |
| t30 | other | 1/5/4 | 0 | 1/1 | pages_scope: expected missing, got unclear; key_features: expected missing, got unclear; budget: expected missing, got unclear; review_rounds: expected missing, got unclear |
