---
title: E-Graph Equality Saturation & Canonical Rewriting
description: How weyl-egraph complements normal forms via deterministic equality saturation, eliminates phase-ordering bugs, optimizes SIR-to-KIR/TIR lowering, and certifies untrusted LLM rewrites.
group: Symbolic & Numerical Algorithms
subgroup: Equality Saturation
order: 17
---

Within Weyl’s four-layer IR stack, `weyl-canonical` and `weyl-egraph` play strictly complementary roles. `weyl-canonical` provides a single $O(|A|+|B|)$ unique normal form for monomials inside high-throughput KIR term streams. At the symbolic template layer (SIR), however, a single physical Hamiltonian admits an **exponential family** of algebraically equivalent forms—differing in translation-orbit representatives, scalar factorizations, operator reorderings, and tensor contraction schedules. Fixed-order rewrite passes suffer from the classic **phase-ordering problem**. `weyl-egraph` uses **equality saturation** to represent all equivalent forms simultaneously in a compact graph, then extracts the globally optimal expression for each downstream backend.

| Dimension | `weyl-canonical` (Normal Forms) | `weyl-egraph` (Equality Saturation) |
| :--- | :--- | :--- |
| **Target IR Layer** | KIR flat term-stream kernel | SIR template layer (prior to KIR / TIR / Lean lowering) |
| **Representation** | Single unique canonical word | Exponential equivalence family in polynomial space |
| **TCB Status** | **Trusted kernel (TCB)** | **Untrusted search**; certified by `verify_sir_equivalence` |
| **Optimization Goal** | Throughput ($\ge 10^7$ terms/s) & byte uniqueness | Global cost minimization (support width, FLOPs, rank) |

## Compact Equivalence Families: E-Graph & Operator Language

`weyl-egraph` is built on `egg` with its `deterministic` feature enabled (`weyl/crates/weyl-egraph/src/egraph.rs`). An e-graph partitions expressions into **e-classes** of semantically equivalent **e-nodes**, whose children reference e-class IDs (`Id`) rather than concrete trees—compressing exponentially many equivalent expressions into polynomial memory.

The SIR local-operator language is defined as:

```rust
/// Lattice site inside a template: unit-cell offset (dx, dy) + sublattice name
pub type SiteKey = (CellOffset, SmolStr);

pub struct Factor {
    pub site: SiteKey,
    pub axis: PauliAxis,
}

define_language! {
    pub enum ENode {
        "word"  = Word(Box<[Id]>), // ordered product of factor classes (empty = identity 1)
        "i"     = I1(Id),          // +i times child class
        "neg"   = I2(Id),          // -1 times child class
        "neg-i" = I3(Id),          // -i times child class
        Factor(Factor),            // single-site Pauli generator, e.g. X@0,1,h
    }
}
```

To uphold Weyl’s determinism guarantee (bit-identical output across machines), saturation never uses wall-clock timeouts; termination is bounded purely by iteration count and node quota:

```rust
pub struct Limits {
    pub max_iterations: usize, // default: 64
    pub max_nodes: usize,      // default: 20_000
}

/// Single rewrite application recorded during saturation for auditable proof traces
pub struct Applied {
    pub rule: &'static str,    // "pauli-mul" | "sort-disjoint" | "phase-flatten"
    pub from: Id,
    pub to: Id,
}
```

Each iteration uses the custom `Composite` searcher to locate e-classes containing `Word` or phase wrappers, then runs `PauliRule` to equate equivalent targets via `egraph.union(class, target)`. With `egg`’s deterministic hashing and `SimpleScheduler`, identical inputs always yield identical saturated graphs, extractions, and `Applied` traces.

## AC and Graded-Commutation Rewrite Rules

Unlike destructive term rewriting, e-graph rules perform only monotonic **unions** and **congruence closure**, never discarding prior representations. `weyl-egraph` organizes rules into two layers:

### 1. Local Operator Algebra Rules (Inside E-Graph Saturation)

Inside e-graph saturation, three local operator algebra rules govern how words simplify. The `pauli-mul` rule contracts adjacent same-site factors ($X_s X_s \leftrightarrow 1$, $X_s Y_s \leftrightarrow i Z_s$, $Y_s X_s \leftrightarrow -i Z_s$), inserting the reduced `Word` alongside phase wrappers `I1`/`I2`/`I3`. Complementing it, `sort-disjoint` applies associative-commutative (AC) reordering across disjoint sites, $A_s B_t \leftrightarrow B_t A_s$ ($s \neq t$), with Majorana and CAR fermionic extensions introducing `I2` ($-1$) according to inversion parity under graded commutation. Meanwhile, `phase-flatten` hoists nested `I1`/`I2`/`I3` nodes out of `Word` products and folds them modulo 4 in $\mathbb{Z}_4$ (for example, `i(neg(w))` $\leftrightarrow$ `neg-i(w)`).

The zero operator is absorbing and final. `zero-absorb` sends every word, phase, adjoint or bracket with a zero argument to `Zero`, and a zero class is opaque: once a node has a zero child, no other rule rewrites it, and the zero class itself is never expanded. After absorption the zero class contains its own parents ($0 = 0 \cdot X$), so expanding them would feed the class back into itself and grow it without bound within one iteration. Likewise `word-flatten` drops an identity factor instead of splicing in its other words ($1 = 1 \cdot 1$). Extraction marks zero separately from the identity — both are the empty word — so a term with a zero factor extracts as `Zero` even when saturation stopped at its bound before absorption reached it. An unevaluated adjoint or bracket never extracts as a word: its count saturates instead of wrapping around.

### 2. Model-Level SIR Canonicalization Rules (`KNOWN_RULES`)

Following e-graph extraction, model-level passes apply the rules cataloged in `weyl-egraph/src/proof.rs`:

| Rule Identifier | Scope | Algebraic Action |
| :--- | :--- | :--- |
| `pauli-mul` / `sort-disjoint` / `phase-flatten` | E-graph local word | Same-site contraction, disjoint AC sort, $\mathbb{Z}_4$ phase hoisting |
| `phase-fold` | Template coefficient | Absorbs outer $\pm 1, \pm i$ phases into exact `ParamPoly` |
| `orbit-shift` | Translation orbit | Shifts template offsets to the lexicographically minimal representative |
| `coeff-normal` / `drop-zero` | Linear combination | Canonicalizes multivariate polynomials and prunes zero templates |
| `merge-coeff` / `factor-scalar` | SIR model | Combines identical normal words or factors shared scalar prefactors |
| `external-candidate` | MCP sandbox | Untrusted candidate rewrite submitted via `weyl.rewrite.propose` |

### Searching rewrite order

With the `mlir` feature, `evolve` measures different rule orders on the same SIR. It checks candidate rewrites and compares the kernels, series and observables produced by the selected and default orders. The output is a JSON array of rule names that `run` can read directly.

```sh
weylc evolve examples/toric_boundary.weyl -o rules.json
weylc run examples/toric_boundary.weyl --rule-priority rules.json
```

## Cost Functions and Extraction for SIR $\to$ KIR / TIR

Once saturation finishes, `egg::Extractor` recursively selects the minimum-cost representative of each e-class. Swapping only the `CostFunction` tailors extraction to each lowering target without phase-ordering regressions:

| Lowering Target | Primary Cost Objective | Physical / Computational Payoff |
| :--- | :--- | :--- |
| **SIR $\to$ KIR (Perturbation)** | $\text{cost}(w) = (|\mathrm{supp}(w)|,\ \text{phase\_depth},\ \text{lex\_rank})$ | Minimizes operator support width and template count, shrinking pCUT cluster enumeration |
| **SIR $\to$ TIR (Tensor Network)** | $\text{cost}(e) = \sum_{\text{contract}} \text{FLOPs}(e) + \lambda \cdot \max \chi_{\text{rank}}$ | Jointly optimizes contraction order, intermediate rank, and bond dimension $\chi$ |
| **String-Diagram SIR $\to$ Lean 4** | Minimum non-trivial rewrite steps | Shortens exported `MonoidalCategory` equality chains |

Below is the SIR $\to$ KIR support-minimizing `CostFunction`: its lexicographic tuple minimizes operator factor count first (directly shrinking cluster length), phase nesting depth second, and breaks ties deterministically:

```rust
struct NormalFormCost;

impl CostFunction<ENode> for NormalFormCost {
    type Cost = (usize, usize, usize); // (factor_count, phase_depth, tie_breaker)

    fn cost<C>(&mut self, enode: &ENode, mut costs: C) -> Self::Cost
    where
        C: FnMut(Id) -> Self::Cost,
    {
        match enode {
            ENode::Factor(_) => (1, 0, 1),
            ENode::Word(children) => {
                let (mut f, mut p, mut t) = (0, 0, 1);
                for &id in children.iter() {
                    let (cf, cp, ct) = costs(id);
                    f += cf; p += cp; t += ct;
                }
                (f, p, t)
            }
            ENode::I1(c) | ENode::I2(c) | ENode::I3(c) => {
                let (cf, cp, ct) = costs(*c);
                (cf, cp + 1, ct + 1)
            }
        }
    }
}
```

::: info Eliminating Phase-Ordering Bugs
In sequential pass pipelines, “factor scalars before orbit-shifting” and “orbit-shift before merging like terms” frequently block each other: unshifted templates hide identical orbits, while eager merging can obscure lower-rank tensor factorizations. Equality saturation explores all rule interleavings concurrently until saturation or node limit, letting `Extractor` choose the globally optimal form in one pass.
:::

## Trusted Equivalence Checker & LLM-Proposed Rewrites

Weyl adheres strictly to the **de Bruijn criterion**: **neither the e-graph search nor an LLM is inside the trusted computing base**. Every rewrite—whether discovered by built-in saturation or proposed by an LLM through `weyl.rewrite.propose`—must pass `verify_sir_equivalence` in `weyl-egraph/src/proof.rs`:

```rust
pub struct EquivalenceProof {
    pub steps: Vec<ProofStep>, // step-by-step trace (rule, template, before, after)
    pub verified: bool,        // set true ONLY by verify_sir_equivalence succeeding
}

pub enum RewriteRejection {
    UnknownRule(String),                                  // trace cites a rule unknown to the kernel
    NotEquivalent(Box<NormalFormCounterexample>),         // exact normal-form witness
    TypeNotPreserved(Box<TypeMismatchCounterexample>),    // which invariant broke, expected vs. got
}
```

The checker enforces two non-negotiable run-time invariants (preservation is proven in Lean for models of Pauli rewriting and term-stream merging, [Type System](./type-theory#_8-1-proven-in-lean) §8.1; the e-graph rewrites themselves are checked one by one). First, exact normal-form equivalence expands both the source and rewritten `SirModel`s into linear combinations keyed by `NormalKey` with exact `ParamPoly` coefficients and checks that $M_{\text{before}} - M_{\text{after}} \equiv 0$; numerical oracles such as ED can **never** approve a rewrite:

```rust
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct NormalKey {
    pub region: RegionClassId,               // translation-equivalence region class
    pub is_unperturbed: bool,                // belongs to H₀ vs perturbation V
    pub word: Vec<(i32, i32, SmolStr, u8)>,  // canonically sorted local operator word
}
```

Second, type-tag preservation re-verifies every output template’s `GradeSet`, `Herm`, and `SuppTemplate` so that no rewrite can weaken physical guarantees or inflate error grades $\varepsilon$.

Below is an untrusted LLM proposal submitted via `weyl-mcp` (`weyl.rewrite.propose`) before kernel certification:

```json
{
  "schema": "weyl.action/v1",
  "kind": "rewrite.propose",
  "graph": "toric_boundary@a1b2c3",
  "rule": "external-candidate",
  "template": "boundary_perturbation_0",
  "before": "X@0,0,d * Z@1,0,h * Y@0,0,d",
  "after":  "i * Z@0,0,d * Z@1,0,h",
  "rationale": "commute Z@1,0,h past Y@0,0,d and contract X*Y = iZ to shrink support"
}
```

The compiler ignores `rationale` completely and passes `before`/`after` to `verify_sir_equivalence`, returning `RewriteRejection::NotEquivalent` if the normal-form difference is non-zero or `RewriteRejection::TypeNotPreserved` if Hermiticity or grade tags fail to match.

### Counterexamples on rejection (CEGAR feedback)

A rejection is not just a string. `RewriteRejection::counterexample()` returns a `RewriteCounterexample` stated in terms of the original model, and `weyl.rewrite.propose` sends it back to the proposer, so the next proposal can be refined against a concrete witness:

| `kind` | Payload |
| --- | --- |
| `normal_form_mismatch` | region class, `H0`/`V` part, canonical Pauli word (empty for the identity), expected and actual exact coefficients, and their exact difference `got − expected` (real and imaginary parts as rationals) |
| `type_mismatch` | template, the failed check (`hermiticity`, `region`, `pauli_grade`, `geometry_or_topo`, `delta_q`), expected, got, detail |
| `unknown_rule` | the cited rule and the full `KNOWN_RULES` list |

For the proposal above, the kernel keeps the stray $i$ phase and reports it as a mismatch on one word:

```json
{
  "status": "rejected",
  "reason": "not equivalent: region 0, V, word Z@0,0,d Z@1,0,h",
  "counterexample": {
    "kind": "normal_form_mismatch",
    "region": 0,
    "part": "V",
    "word": "Z@0,0,d Z@1,0,h",
    "expected_real": "0", "expected_imag": "0",
    "got_real": "0",      "got_imag": "1",
    "delta_real": "0",    "delta_imag": "1"
  }
}
```

The witness gives the proposer information only. It cannot write anything: the templates stay unchanged, and the next candidate goes through the same check.

## Worked Example: Saturating and Certifying a Boundary Template

Consider an unsimplified local boundary product generated during symbolic composition:

$$T = \big(X_{(0,0),d} \, Z_{(1,0),h}\big) \cdot \big(Y_{(0,0),d}\big)$$

Once `ENode::Word([X@0,0,d, Z@1,0,h, Y@0,0,d])` enters the e-graph, saturation unfolds in three steps: `sort-disjoint` commutes the disjoint factors into `[X@0,0,d, Y@0,0,d, Z@1,0,h]`, `pauli-mul` contracts same-site `X·Y` into `I1(Z@0,0,d)`, and `phase-flatten` hoists `i` to produce `I1(Word([Z@0,0,d, Z@1,0,h]))`. Extraction then chooses the 2-site word `i · Z@0,0,d Z@1,0,h` over the 3-factor original, and `phase-fold` absorbs $i$ into the template’s coefficient polynomial while recording each `ProofStep`. Finally, `verify_sir_equivalence` independently evaluates `canonical_word` and `ParamPoly` for both models, confirms exact equality and preserved `Herm` tags, sets `verified = true`, and clears the rewritten SIR for KIR lowering.

`weylc run` applies this before scheduling, once per Hamiltonian split: the model, or each pCUT expansion's own split. A candidate is adopted only if the checker verifies it and it fits within the input's template and factor cost; otherwise the input is kept. The JSON report records each proof under `pipeline.rewrites`, keyed by expansion name, or `model` when there is no expansion. `dump-ir --emit sir` and the independent ED oracle use the direct HIR lowering.
