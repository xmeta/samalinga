# Candidate finite-model semantics: modality and causality (Issue #4)

Status: **experimental design, not adopted surface grammar**. This separate executable kernel is for public synthetic model checks. It does not change the fixed dev96 dataset, grammar, production parser, current meaning IR or the accepted Issue 8/9 results. No new particles or roots are selected. A later reviewed proposal must connect neutral meaning structures, lexical forms and explicit evaluation contexts.

## Modality

A finite model specifies named worlds, partial Boolean atom valuations, and two distinct relations: alethic accessibility (possible alternatives) and deontic ideal alternatives. At a world, possible/necessary quantify existentially/universally over the alethic successors; permitted/obligatory quantify existentially/universally over the deontic successors. This is a chosen simple ideal-world interpretation, not the only deontic logic. A specified deontic row must be nonempty. A missing row or valuation is unknown (null), not false or a known empty set; a known empty alethic row gives classical vacuity (necessary true, possible false). Strong Kleene connectives propagate missing information; the paired modal operators retain duality. No assumption of reflexivity, transitivity, S5, common agents, time, or actual-world truth. A modal statement is evaluated only relative to a supplied model; possible is not probable and permission is not physical feasibility.

## Causality

A finite deterministic acyclic Boolean structural-equation model consists of exogenous values and topologically ordered endogenous equations. An intervention replaces a named endogenous equation with a Boolean constant; all other equations and exogenous values are preserved. A positive-event local but-for witness requires both cause and effect true in the actual model, and the effect false after intervention setting the cause false. A successful witness is conditional on the supplied model, not an assertion that a real cause has been established. Non-witnesses are marked not_established rather than false causal claims: overdetermination, preemption, alternative contingencies, probabilistic causality and actual-causation definitions are outside this bounded kernel. Equal observational values and material implication alone do not establish an intervention effect. Entity-cause constructions need an explicit event/agent mapping; the current ma placeholder is not reclassified.

## Verification and limitations

Run `node evaluation/modal-causal-check.mjs` (Node 22+, no dependencies/network). Exhaustively test the 27 three-world partial valuation combinations for existential/universal evaluation and duality, plus explicit nested, empty, missing and invalid cases. Separate synthetic causal fixtures distinguish a direct edge, common cause with identical observations, overdetermination and direction. Verify intervention semantics, rejection of invalid models and no input mutation. CI reports checked-out SHA, source hashes, individual results and counterexamples. No claim of independent human semantic gold or new dev96 matches; the current structural pilot remains 82/96 until a reviewed language integration is performed. No protected data.

Background references (design adapted, not copied):
- Stanford Encyclopedia of Philosophy, Modal Logic: https://plato.stanford.edu/entries/logic-modal/
- Stanford Encyclopedia of Philosophy, Deontic Logic: https://plato.stanford.edu/entries/logic-deontic/
- Stanford Encyclopedia of Philosophy, Causal Models: https://plato.stanford.edu/entries/causal-models/
