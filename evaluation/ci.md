# Public development evaluation CI

Related: #7 #8 #9 #10 #12. This adds a public, offline Node.js 22 pilot. It does not replace the existing check workflow.

Run `node evaluation/pilot-ci.mjs` from the repository root. JSON includes SHA-256 of input files, checked-out commit when running on Actions, Node version, counts, failures and explicit limitations. Push/PR/manual runs publish the JSON artifact for 30 days. No external npm packages, API keys, model calls, participant records or private holdout are needed. On pull_request, GITHUB_SHA is the checkout merge commit, not the source head; use the run metadata for both.

Gate: ordinary public corpus and generated pronoun/root cases must all roundtrip; metric self-checks must pass. Generated atoms only cover roots whose first argument is entity. The two known boundary counterexamples in #7 are diagnostic-only and must remain visible; fixing and enforcing the full roundtrip invariant belongs to #7. A green pilot does not imply #7 is resolved or establish correctness of semantics.

Lexical diagnostics: exact ASCII token segmentation counts/witnesses and Levenshtein-distance-one pairs; no inference about legal sentence ambiguity or actual audio recognition. Report raw counts, not an arbitrary composite language score. No regression threshold on lexical diagnostics until a versioned target is justified and reviewed.

Next: #8 establishes the independent corpus and protocol; #9 adds independently annotated semantic fixtures and comparable baselines; #10 adds audio/human data under consent; #11 conducts randomized learning experiments; #12 adds model benchmarks and corrected confidence intervals. Public CI must never ingest private holdout contents, participant identifiers or recordings. Independent evaluation and release acceptance are separate; no superiority claim from this workflow.
