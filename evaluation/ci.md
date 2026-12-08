# Public development evaluation CI

Related: #7 #8 #9 #10 #12. This adds a public, offline Node.js 22 pilot. It does not replace the existing check workflow.

Run `node evaluation/pilot-ci.mjs` from the repository root. JSON includes SHA-256 of input files, checked-out commit when running on Actions, Node version, counts, failures and explicit limitations. Push/PR/manual runs publish the JSON artifact for 30 days. No external npm packages, API keys, model calls, participant records or private holdout are needed. On pull_request, GITHUB_SHA is the checkout merge commit, not the source head; use the run metadata for both.

Gate: ordinary public corpus and generated pronoun/root cases must all roundtrip; metric self-checks must pass. Generated atoms only cover roots whose first argument is entity. The two earlier #7 counterexamples must now be rejected by the updated admission limits (canonical size and AST depth respectively); pilot fails if these expected rejections are not observed. This does not independently resolve #7 or prove correctness of all semantics.

Lexical diagnostics: exact ASCII token segmentation counts/witnesses and Levenshtein-distance-one pairs; no inference about legal sentence ambiguity or actual audio recognition. Report raw counts, not an arbitrary composite language score. No regression threshold on lexical diagnostics until a versioned target is justified and reviewed.

Next: #8 establishes the independent corpus and protocol; #9 adds independently annotated semantic fixtures and comparable baselines; #10 adds audio/human data under consent; #11 conducts randomized learning experiments; #12 adds model benchmarks and corrected confidence intervals. Public CI must never ingest private holdout contents, participant identifiers or recordings. Independent evaluation and release acceptance are separate; no superiority claim from this workflow.

Run `node evaluation/research-check.mjs` for the additional EBNF LL(1), codeword decodability and structural meaning tests. See [research roadmap](research.md). Both JSON reports are uploaded together. The research checks do not evaluate human or multilingual superiority.
