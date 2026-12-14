---
title: Verifiable Operator Rewriting with E-Graphs in Weyl
description: Starting from the phase-ordering problem at the SIR layer, how weyl-egraph combines egg equality saturation, independent normal-form verification, counterexample feedback, and string-diagram search.
date: 2026-12-15
---

In the Weyl compiler, algebraic correctness is guaranteed by a deterministic kernel and independent oracles; LLMs and search engines alike live outside the trusted computing base (TCB). `weyl-egraph` is how that boundary is enforced for operator rewriting. At the mid-level SIR (symbolic template IR), it uses equality saturation to explore equivalent forms of local operators, while the verifier in `weyl-egraph::proof` decides whether any rewrite is actually adopted.

This post documents the design, theoretical background, and current boundaries of that implementation; for concrete interfaces and code details, see the [equality saturation documentation](/en/docs/egraph-rewriting).

## Why Not Greedy Simplification

At the low-level KIR term stream, `weyl-canonical` produces a single unique canonical word, optimizing for throughput and byte-level determinism. One layer up, at SIR, a Hamiltonian is written as a collection of templates carrying translation orbits, parametric polynomial coefficients, and local operator words, so the same physical operator has many equivalent representations. Pauli factors on the same site can merge and absorb phases, factors on disjoint sites commute, translation-orbit representatives can shift, and like terms, zero terms, and common scalar factors can be arranged in multiple ways. At the same time, different downstream backends care about different metrics: some want smaller local support width, while others want fewer templates.

Applying greedy rewrites in a fixed order quickly runs into the phase-ordering problem. Shifting an orbit before merging can yield a different result from merging before shifting; a step that looks shorter locally may block a much larger simplification downstream. Manually tuning pass order is tedious, and once an order is hard-coded it is hard to tell whether a better representation still exists.

An e-graph stores all equivalent forms produced by rewriting together in one data structure, so search does not have to commit to one choice over another along the way.

## Congruence Closure and Equality Saturation

An e-graph partitions expressions into equivalence classes (e-classes), each containing a set of e-nodes whose children point to e-class IDs rather than concrete subtrees. It maintains equivalence classes with a union-find structure and uses congruence closure to ensure that whenever corresponding children are equivalent, their parent expressions are automatically equivalent as well. The classic efficient algorithm for congruence closure is due to Downey, Sethi, and Tarjan [4].

Equality saturation [1] builds on this by repeatedly applying equational rules, monotonically merging (`union`) the e-classes on both sides of each rule until a fixed point or resource limit is reached. Old expressions are never discarded, allowing the graph to represent exponentially many equivalent forms in polynomial space. Once saturation finishes, an extractor selects one representative from each e-class according to a given cost function [2].

For Weyl, this brings two advantages. First, rule ordering does not need to be chosen upfront. Second, the extracted expression is treated merely as a candidate and still undergoes independent checking, so both the `egg` engine and any heuristics remain outside the TCB—any mistake is caught at verification time. This mirrors the de Bruijn criterion [5] common in proof assistants.

## The SIR Equality Saturation Pipeline

### Local Operator Language

`weyl-egraph` uses `egg` [2] with the `deterministic` feature enabled. Its term language is defined in `weyl/crates/weyl-egraph/src/egraph.rs`, with the following core e-nodes:

```rust
pub enum ENode {
    "word" = Word(Box<[Id]>),       // Ordered product of Pauli factors; empty word is identity
    "i" = I1(Id),                   // +i times child class
    "neg" = I2(Id),                 // -1 times child class
    "neg-i" = I3(Id),               // -i times child class
    "adj" = Adj(Id),                // Hermitian adjoint x†
    "comm" = Comm([Id; 2]),         // Commutator [a, b]
    "anticomm" = AntiComm([Id; 2]), // Anticommutator {a, b}
    "zero" = Zero,                  // Identically zero operator
    Factor(Factor),                 // Single-site Pauli factor, e.g. X@(0,0)[d]
}
```

This models the algebra of lattice Pauli words [9]. Factors on the same site satisfy relations such as $X Y = i Z$ and $X^2 = 1$; factors on distinct sites commute; overall phases live in $\mathbb{Z}_4$; the adjoint is an involutive anti-automorphism; and commutators and anticommutators are defined from multiplication and addition. There are 10 rules in total: `pauli-mul`, `sort-disjoint`, `phase-flatten`, `phase-pull`, and `word-flatten` handle factor contraction, disjoint-site sorting, and phase flattening; `adj-eval` pushes adjoints through factors and products; `comm-eval` determines whether a commutator or anticommutator vanishes based on the parity of anticommuting factors; `bracket-sym` and `bracket-phase` capture the symmetry and bilinearity of brackets; and `zero-absorb` absorbs any term with a zero child into `Zero`.

Two expansion loops in this rule set must be sealed off explicitly: $0 = 0 \cdot X$ and $1 = 1 \cdot 1$. Left unconstrained, a single saturation iteration would grow new nodes without bound. The implementation treats the zero e-class as opaque—once a term is equated to zero, no rule other than `zero-absorb` expands it—and `word-flatten` only simplifies in one direction, dropping identity factors without splitting an empty word back into products of identities. Saturation tests cover these boundaries.

### Saturation and Extraction

During saturation, a custom `Composite` searcher locates e-classes containing `Word` or phase wrappers, and `PauliRule` enumerates mergeable target nodes. Congruence closure and the scheduling loop are handled by `egg`; we supply only the term language, rules, and cost function.

Extraction is governed by `WordCost`. It first distinguishes zero from non-zero, then compares the count of unevaluated adjoints or brackets, word length, lexicographic order of the factor sequence, and overall phase. As a result, terms already reduced to "phase × Pauli word" are preferred, and irreducible brackets are never mistaken for plain ordered words. When many templates are processed together, the extractor performs batched extraction across multiple roots, dispatching to a GPU compute shader when the candidate set is large enough and falling back to CPU when no device is available or the batch is small. Tests verify that both paths produce identical results.

To preserve byte-level determinism, saturation never uses wall-clock timeouts; it bounds execution purely by iteration count and node quota (64 iterations and 20,000 nodes by default), preventing machine load variations from affecting compiler output. The engine pins `egg`'s deterministic hashing and `SimpleScheduler`, recording every fired `Applied` trace entry. When a limit is hit, the `truncated` flag is preserved honestly rather than pretending saturation reached a fixed point.

### Template-Level Canonicalization

After local word saturation completes, `SirRewriter::simplify` performs template-level cleanup. `phase-fold` absorbs real phases (currently $-1$) into exact parametric polynomials (`ParamPoly`), leaving candidates with non-real phases as their original templates; `orbit-shift` moves templates translated along the periodic $x$ direction to their minimum-$x$ representative; `coeff-normal` then canonicalizes coefficient representations, and `merge-coeff` and `drop-zero` combine templates with identical local operators and discard identically zero terms.

A candidate model is adopted only if it passes the trusted verifier and its `model_cost` (template count plus total local factors across all templates) is no higher than the original model's; otherwise the input is returned unchanged. `weylc run` runs this pipeline on each Hamiltonian segment (either the base model or each pCUT expansion order) before scheduling and records the proof under `pipeline.rewrites` in the JSON report. `dump-ir --emit sir` and the independent ED oracle still read directly from HIR lowering and are unaffected by this optimization path.

## Independent Verifier

Separating search from verification is the core constraint of `weyl-egraph`. `verify_sir_equivalence` in `weyl/crates/weyl-egraph/src/proof.rs` neither trusts the e-graph engine nor parses any explanation from an LLM; instead, it independently computes the exact normal form of both `SirModel`s before and after rewriting.

Specifically, it iterates over every template, multiplies out local Pauli factors into canonical words (merging same-site factors while accumulating phases, and sorting disjoint sites by site key), and accumulates them keyed by `NormalKey`—which encodes the translation region class, whether the term belongs to $H_0$ or perturbation $V$, translation axes, bulk exclusion metadata, and placement footprint on open strips. It then expands each canonical word's coefficient into exact real and imaginary `ParamPoly` parts and verifies key by key that the difference between the before and after linear combinations is identically zero.

Equality checking uses exact rational polynomials throughout—never floating-point residuals, and never numerical oracles such as ED agreement as a substitute. On mismatch, the verifier returns a structured `NormalFormCounterexample` pinpointing the affected region, $H_0$/$V$ partition, canonical word, expected and actual real/imaginary coefficients, and their difference.

Beyond operator equivalence, the verifier checks that geometry, topological data, and fermionic SW model definitions are unchanged; confirms that each output template's Hermitian or anti-Hermitian flag matches the actual phase of its local word; and checks that support sites, region classes, Pauli grading, $\Delta Q$ selection rules, and strict-representation tags are all preserved.

The `placement_footprint` and bulk exclusion metadata inside `NormalKey` are easy to overlook. For bulk templates on an open strip, cancelling certain same-site factors leaves the operator itself unchanged, yet can change which rows the template may legally be placed on. Including this metadata in the normal-form key blocks spurious rewrites where the operator agrees but the expansion domain shifted.

Finally, for proof traces, the verifier checks only that every rule name belongs to `KNOWN_RULES`; actual acceptance is decided solely by the normal forms and type tags of the two models themselves. Even if someone forges a plausible-looking `ProofStep` chain, any non-equivalent rewrite is still rejected.

## LLM Rewrite Proposals and Counterexample Feedback

External proposers in an MCP session (including LLMs) can submit candidate SIR models through `weyl.rewrite.propose`. The kernel has a single code path: deserialize the JSON into a `SirModel` and hand it to `SirRewriter::accept_candidate`, which invokes `verify_sir_equivalence`. If it passes, the current templates are replaced and the acceptance counter is incremented; if it fails, the original templates remain intact and the rejection reason and counterexample are returned.

This forms a compact CEGAR loop [6] in which the proposer can refine its next attempt using the returned counterexample. A syntactically valid proposal that fails verification does not mutate session state, though it is still billed as an action and recorded in telemetry; malformed requests are rejected before accounting. Rejection reasons distinguish `UnknownRule`, `NotEquivalent`, `TypeNotPreserved`, and similar causes, and counterexamples are expressed in terms of canonical words and coefficients from the original model space rather than a bare "verification failed" message.

Tests cover cases where reordering templates must succeed, deleting a template must be rejected with a counterexample, and adopting an equivalent rewrite leaves all downstream physical results unchanged.

## Why `egg`, Without Treating It as a Prover

During design we evaluated `egglog` [3], and stayed with `egg` primarily for engineering fit and determinism constraints. Our matching targets are variable-length `Word` nodes and phase wrappers; `egg` lets us write a custom `Searcher`, so `Composite` can perform those structural checks directly. Combined with the `deterministic` feature, fixed quotas, and `SimpleScheduler`, identical inputs reproducibly yield the same graph, extracted expression, and trace. Because proof verification lives completely independently in `weyl-egraph::proof`, even swapping out the search engine later would not enlarge the TCB.

Equality saturation is bounded search, not a complete theorem prover. Under default quotas it may stop in the `truncated` state and miss some equivalent forms. That only leaves optimization on the table and never affects correctness, because every adopted rewrite must pass normal-form verification.

## Union-Find Saturation in String-Diagram Search

`weyl-egraph` also includes `diagram.rs` for string diagrams. Unlike the e-graph above with subterm hash-consing and congruence closure, this module performs whole-diagram union-find saturation search.

String diagrams here represent morphisms in a free (braided) monoidal category: wires represent objects, nodes represent generating morphisms, and each layer consists of ordered nodes together with wires passing to their left and right. Search permits only two kinds of steps—the interchange law and rule replacement—expanding outward simultaneously from both sides of the equation, selecting diagrams to expand by a heuristic guidance score, merging equivalent endpoints with union-find, and recording each step as a justification edge. When both sides land in the same equivalence class, a proof is traced back through the justification forest and replayed step by step by `Proof::proves`; if replay fails, search returns `SearchFailure::Unverified`.

For goals that repeatedly apply a binary generator, `weylc diagram` first tries direct merge sort; other goals run e-graph search, choosing a guidance mode from geometric heuristics (layer displacement, strand diameter, ATG half-perimeter). Passing `--egraph` skips direct construction and forces search. This approach draws on graphical calculi for monoidal categories and string-diagram rewriting [7,8]: every interchange and rule step is an instance of a categorical axiom or user declaration, and validity is still guaranteed by replay verification.

## Summary

In Weyl, e-graphs solve the phase-ordering problem so that rewriting is no longer bound to a fixed pass order. None of the search machinery—whether `egg`, the GPU extractor, or an LLM—needs to be trusted; whether a rewrite takes effect depends solely on the normal-form and type checks in `verify_sir_equivalence`.

## References

1. Ross Tate, Michael Stepp, Zachary Tatlock, Sorin Lerner. *Equality Saturation: A New Approach to Optimization*. POPL 2009. DOI: [10.1145/1480881.1480915](https://doi.org/10.1145/1480881.1480915). Extended version in *Logical Methods in Computer Science* 7(1:10), 2011.
2. Max Willsey, Chandrakana Nandi, Yisu Remy Wang, Oliver Flatt, Zachary Tatlock, Pavel Panchekha. *egg: Fast and Extensible Equality Saturation*. POPL 2021, PACMPL 5(POPL):23. DOI: [10.1145/3434304](https://doi.org/10.1145/3434304).
3. Yihong Zhang et al. *Better Together: Unifying Datalog and Equality Saturation*. PLDI 2023, PACMPL 7(PLDI):111. DOI: [10.1145/3591239](https://doi.org/10.1145/3591239).
4. Peter J. Downey, Ravi Sethi, Robert Endre Tarjan. *Variations on the Common Subexpression Problem*. Journal of the ACM 27(4):758–771, 1980. DOI: [10.1145/322217.322228](https://doi.org/10.1145/322217.322228).
5. Henk Barendregt, Freek Wiedijk. *The Challenge of Computer Mathematics*. Philosophical Transactions of the Royal Society A 363(1835):2351–2375, 2005. [https://royalsocietypublishing.org/rsta/article/363/1835/2351/52142](https://royalsocietypublishing.org/rsta/article/363/1835/2351/52142).
6. Edmund Clarke, Orna Grumberg, Somesh Jha, Yuan Lu, Helmut Veith. *Counterexample-Guided Abstraction Refinement*. CAV 2000, LNCS 1855, pp. 154–169. DOI: [10.1007/10722167_15](https://doi.org/10.1007/10722167_15).
7. Peter Selinger. *A Survey of Graphical Languages for Monoidal Categories*. In *New Structures for Physics*, Lecture Notes in Physics 813, Springer, 2011, pp. 289–355. [arXiv:0908.3347](https://arxiv.org/abs/0908.3347).
8. Filippo Bonchi, Fabio Gadducci, Aleks Kissinger, Paweł Sobociński, Fabio Zanasi. *Rewriting modulo symmetric monoidal structure*. LICS 2016, pp. 1–10. DOI: [10.1145/2933575.2935316](https://doi.org/10.1145/2933575.2935316). [arXiv:1602.06771](https://arxiv.org/abs/1602.06771).
9. Michael A. Nielsen, Isaac L. Chuang. *Quantum Computation and Quantum Information*. Cambridge University Press, 2000.
