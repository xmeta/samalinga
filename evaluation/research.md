# Research-backed development roadmap

Approved direction: preserve everyday SVO-like expression and optional explicit precision; evaluate against Lidepla and Lojban rather than assume superiority. Related #2 #3 #4 #5 #8 #9 #10 #11 #12. Research references are bibliographic links, not imported data or reproduced papers.

| Research | Engineering application | Status |
|---|---|---|
| Kuhn (2014), [CNL classification/PENS](https://aclanthology.org/J14-1005/) | precision, expressiveness, naturalness, simplicity reported separately; cross-cultural learning separate | planned #8 |
| Lasser et al. (2019), [Verified LL(1) parser generator](https://doi.org/10.4230/LIPIcs.ITP.2019.24) | EBNF lowering, FIRST/FOLLOW and predictive table; separate syntax recognizer | prototype in evaluation/grammar-ll1.mjs; no Coq proof |
| Ranta (2009), [GF multilingual grammar](https://doi.org/10.1111/j.1749-818X.2009.00155.x) | language-independent abstract structure and per-language adapters | meaning-structure-v0 prototype, only Samalinga adapter, local provisional concepts |
| [Sardinas–Patterson criterion, alternative proof (1963)](https://www.sciencedirect.com/science/article/pii/S001999586380011X) | residual reachability with ambiguity witness | implemented, unrestricted ASCII lexicon only |
| Mortensen et al. (2016), [PanPhon](https://aclanthology.org/C16-1328/) | IPA articulatory distances, then L1-specific confusion matrices | planned #10; no payload imported |
| [Lexibank 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9203750/), [Lexibank 2](https://pubmed.ncbi.nlm.nih.gov/40469274/), [Concepticon](https://concepticon.clld.org/), [PHOIBLE](https://phoible.org/) | concept IDs, candidate roots, phoneme inventory and genealogy/region-balanced sampling | planned #3 #10; dataset/version/license approval before import |
| Blasi et al. (2016), [sound–meaning associations](https://doi.org/10.1073/pnas.1605782113) | compare sound-symbolism candidate vs borrowing-only baseline on unseen concepts | planned #10; not universal |
| Coupé et al. (2019), [encoding efficiency](https://pubmed.ncbi.nlm.nih.gov/32047854/) | accurate conveyed meaning units/time; distinguish bits from task units | planned #9 #11 |
| Gibson et al. (2019), [efficiency and complexity](https://www.sciencedirect.com/science/article/pii/S1364661319300580) | Pareto optimize learning, accuracy, expressiveness, communication cost and fairness | planned #9 #12 |
| Kirby et al. (2008), [iterated learning](https://doi.org/10.1073/pnas.0707835105) | experimental transmission chains with semantic preservation constraints | planned #11 |
| Kim & Linzen (2020), [COGS](https://aclanthology.org/2020.emnlp-main.731/) | held-out lexical combinations, structural generalization and scope | planned #12; create own fixtures |
| Westfall et al. (2014), [power with sampled stimuli and participants](https://pubmed.ncbi.nlm.nih.gov/25111580/) | sample both items and people; preregister power and mixed-effects analysis | planned #8 #11 |

## Implemented and testable

Run node evaluation/research-check.mjs. It reads actual EBNF, converts supported EBNF syntax into BNF, computes FIRST/FOLLOW, reports LL(1) predictive conflicts, nullable-prefix cycles and unproductive rules. It recognizes independently tokenized public examples, without claiming correctness of semantic admission or machine-checked proof. Changing grammar triggers recalculation; unsupported syntax fails. Terminal categories root/name are abstract and depend on disjoint validated lexical classes.

Residual analysis reports unrestricted concatenation decodability for roots, particles and union. A collision gives two actual different sequences, not just a similarity score. It does not model stress, legal sentence constraints, phonemes or human hearing. Do not make unrestricted unique decodability a mandatory release gate without design decision.

The meaning projection normalizes bound variable names to de Bruijn indices, preserves argument roles, proposition structure, unresolved descriptions, unspecified slots, time and negation order, and evidence as a claim (not truth). IDs and roles are tentative English labels; conjunction and causation are structural placeholders, not fully interpreted semantics. A cross-language registry with independent annotations and adapters remains necessary. No score from self-projection is evidence of superiority.

## Next experiments and acceptance

1. Review actual lexical classes and parser equivalence, add generated + mutated syntax/semantic tests and independent expected meanings. Keep proof vs tests distinct.
2. Review concept registry and add natural Lidepla/Lojban adapters with independent bilingual adjudication; preserve unsupported cases in denominator. Freeze dev96 and independent holdout144 as in #8; no public holdout content.
3. Register external data source, exact version, source/subdataset license, redistribution/processing rights and hashes before access/import. Start with concept coverage and feature-distance experiment on permitted data. Do not stall original-code development on unrelated assets.
4. Compare stress/boundary/phonotactic alternatives, document Pareto trade-offs, run L1-stratified hearing and learning experiments. Do not choose weights on holdout.
5. Implement paired metric and corrected CI calculation, run real comparative evaluation when bilingual task data and participants are available. No artificial ratings or invented real results.

This is a staged research implementation, not completed v0.1 or proof of superiority. Independent review by metasquare-jp and exact-head CI required; xmeta owns code/PR/Issue operations.
