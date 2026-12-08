# Experimental surface candidate (not adopted)

This proposal connects the accepted experimental finite modal/causal model kernel to a **separate candidate grammar**. The production grammar, parser, lexicon, meaning IR, fixed public dev96 and Issue 8/9 experiments remain unchanged.

## Candidate tokens and syntax

| Candidate token | Formula form | Structural meaning |
|---|---|---|
| po | po ke P ki | possible(P) |
| ni | ni ke P ki | necessary(P) |
| do | do ke P ki | obligatory(P) |
| pu | pu ke P ki | permitted(P) |
| ca | ca ke P ki ke Q ki | cause_event(P,Q), a directional event-causal claim |

These five provisional CV tokens are chosen for distinctness from the current written inventory and conformity to the one-syllable pattern only. No etymological, acoustic, cross-language learning, or future 300-root suitability has been established. The grammar is predictive; explicit groups delimit scope. Existing ma remains a causation placeholder; do not equate an entity-causer with an event variable.

Use `analyzeCandidate(input)` from `evaluation/candidate-surface.mjs` to parse, generate the canonical form using the existing AST serializer, and return the candidate structural meaning IR. The candidate parser is a deliberately isolated fork of the reference parser at b075815 (same algorithm, not independently implemented for this extension). The candidate meaning and dev96 pilot likewise fork their baseline counterparts to preserve frozen inputs. A future adoption needs reviewed shared architecture and migration of the frozen evaluation protocol to a new version; do not rewrite the old experiment.

## Explicit executable grounding

`evaluateCandidate(input, context)` requires explicit bindings from **unmarked, complete atomic sentences** (normalized to canonical strings) to finite-model atom/event IDs. It never infers referents, predicate extensions, or causality from text. The supported grounded atoms are simple root predicates with pronoun/name/simple-description entity arguments, no unspecified/proposition terms or derived predicates. Duplicate canonical bindings are rejected. Missing binding is an error; missing valuation/accessibility in an otherwise specified modal model gives unknown. Only modal/Boolean operators over grounded atoms are executable in modal mode. Quantification, tense, propositional attitudes, arbitrary nested causal evaluation, and marked mood/evidence sentences are not truth-evaluable by this adapter. Structural parsing can preserve them without evaluating them.

For causal mode only a top-level unmarked ca with two groundable atomic propositions is accepted. Both must map to distinct endogenous variables. The returned result is the kernel's bounded positive-event but-for witness, not a truth value for every causal claim. Common-cause and overdetermination examples are not_established, not general causal negations. Reported/hypothetical causal claims can be parsed but are not converted to established causes. No real-world causal inference.

## Public structural pilot

Run `node evaluation/candidate-surface-check.mjs` on Node 22+. All 96 original targets remain in the denominator. Compare the baseline 82 structural matches to the candidate projection and keep all original matches. Five modal and two event-cause tasks now have candidate structural encodings (89/96), leaving seven outside. Three entity-cause tasks still lack the necessary event/agent semantics. The seven new matches are parse/serialization/structural-projection checks, NOT seven successful truth evaluations; the report's synthetic grounded model tests are separate. No human evaluation, independent semantic gold, formal expressibility, holdout, naturalness, efficiency or language superiority claim.

The test checks candidate LL(1), token collision, old positives/negatives, old dev96 matches and new exact target IDs, scoping, invalid inputs, resource limits, explicit grounding and modal/causal counterexamples. A separate CI publishes a source-hashed JSON report. No adopted specification or baseline pin changes.
