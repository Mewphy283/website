---
title: Lean 4 Theorem-Proving Backend
description: Architecture of weyl-lean, the four-stage verification pipeline, untrusted translation to Lean 4 / Mathlib, sandboxed tactic search, axiom auditing, and end-to-end proof example.
group: PL & Formal Methods
subgroup: Formal Verification
order: 14
---

Weyl’s core type checker $\lambda_{\mathrm{Weyl}}$ deliberately restricts itself to a decidable fragment of index theories and refinements. Theoretical physics, however, routinely relies on **universally quantified algebraic and categorical identities**—such as “for every finite group $G$ and subgroup $H$, the ribbon boundary projector $A_H$ is idempotent and modular-invariant” or “for all $G, K$, $[A_v^K, T_l^K] = 0$.” Rather than polluting the core type checker with undecidable dependent types, Weyl routes these proof obligations through the orchestration-layer crate `weyl-lean` to a Lean 4 theorem-proving backend.

::: info Why Lean 4 Is a Backend Rather Than Weyl’s Core
Lean 4 excels at minimal-TCB kernel certification inside an axiomatically closed system, whereas Weyl’s primary workload is deterministic $10^7\text{–}10^8$-term series expansion, external-memory merge-sorting, truncation-error tracking, and ED oracle comparison—objects that are not theorems at all. Weyl therefore adopts a **complementary division of labor**: high-throughput symbolic and numerical kernels stay in Rust with full control over memory layout and SIMD, while Lean 4 acts as an independent theorem backend for universal claims, string-diagram chains, and type-system metatheory.
:::

## `weyl-lean` Architecture and Four-Stage Pipeline

`weyl-lean` sits in the orchestration layer (depending on `weyl-types` and `weyl-mcp`, never entering the numerical kernel dependency graph). Every `theorem` declaration flows through four stages in `weyl-lean/src/lib.rs`:

```rust
pub struct InstanceComparison {
    pub group: String,
    pub claim: String,
    pub holds: usize,
    pub fails: usize,
    pub skipped: usize,             // cocycle instances outside Q skip Lean decide
    pub disagreement: Option<String>,
}

pub enum ClaimStatus {
    Proved(ProofReport),            // fresh Lean kernel + clean axiom audit
    Unproved(ProofReport),          // budget exhausted; residual goals saved for handoff
    Assumed { cite: String },       // axiom cite(...), propagated as unproved hypothesis
}

pub enum TheoremStatus {
    /// Stage 1: exact finite-group evaluation found a counterexample; Lean is never invoked.
    Refuted(eval::Counterexample),
    /// Stage 3: two-sided instance comparison disagreed; the translator itself has a bug.
    TranslationMismatch(InstanceComparison),
    /// Stage 4: per-claim verdict (Proved, Unproved, or Assumed).
    Checked(Vec<(String, ClaimStatus)>),
}
```

In the first stage, exact finite-group falsification (`eval::falsify`) evaluates every claim inside Weyl’s exact kernel over the finite groups listed in `falsify` (such as $S_3, D_4, Q_8, A_4$) before Lean is ever invoked; any counterexample immediately halts the pipeline with `TheoremStatus::Refuted`, filtering false conjectures at negligible cost. Each surviving claim then enters formal translation (`translate::translate_claim`), which lowers it into a `LeanStatement` targeting `WeylLib` and Mathlib together with a human-readable correspondence table mapping every Weyl subexpression to its Lean term.

Because **the translator is not in the TCB**, the third stage runs a two-sided instance comparison (`compare_instances`) to guard against proving a mistranslated proposition: `weyl-lean` emits concrete finite-group instances from Weyl’s own Cayley tables, asks Lean’s kernel to `decide` each translated instance, and checks case-by-case agreement with Stage 1 while auditing `#print axioms`, aborting with `TranslationMismatch` on any discrepancy. Only claims that pass comparison enter the fourth stage, sandboxed tactic search and kernel certification (`prove::search` and `Sandbox::check`), where tactics are proposed inside a budgeted sandbox and logged, and a claim becomes `ClaimStatus::Proved` only after a fresh Lean process accepts the entire file with clean axioms.

## Translation from Weyl HIR/SIR to Lean 4 and Mathlib

`weyl-lean/src/translate.rs` maps Weyl’s algebraic declarations onto Mathlib and Weyl’s companion library `WeylLib`:

| Weyl Surface / IR Construct | Lean 4 / Mathlib Target | Notes |
| :--- | :--- | :--- |
| `G : finite group` | `(G : Type) [Group G] [Fintype G] [DecidableEq G]` | Standard finite-group typeclasses |
| `H : subgroup of G` | `(H : Subgroup G) [DecidablePred (· ∈ H)]` | Subgroup with decidable membership |
| `μ : 2-cocycle on H` | `groupCohomology.cocycles₂ H (Units K)` | Mathlib group cohomology 2-cocycle |
| `Ribbon(G)` basis $F[g, h]$ | `WeylLib.RibbonAlg G K` | Finitely supported $G \times G \to K$, $K = \mathbb{Q}(\zeta_n)$ |
| `1/\|H\| Σ_{h₁,h₂∈H} F[h₁,h₂]` | `Ribbon.boundary H` ($A_H$) | Pattern-recognized and cross-checked in Stage 3 |
| `1/\|H\| Σ alt_μ(h₁,h₂) F[h₁,h₂]` | `Ribbon.twisted H μ` | Twisted boundary, $\mathrm{alt}_\mu(g,h) = \mu(g,h)/\mu(h,g)$ |
| `1/\|G\| Σ_{h∈G} F[1,h]` | `Ribbon.vacuum G` ($\Omega$) | Vacuum projector |
| String-diagram SIR chain | `MonoidalCategory` / `BraidedCategory` chain | Associator/unitor steps discharged via `coherence` |

::: warning Untrusted Translation Discipline
Recognizing explicit sums as library constants (`Ribbon.boundary H`, `Ribbon.vacuum G`) inside `translate::recognize` is purely an untrusted optimization. Because Weyl’s kernel evaluates the raw sum literally during `eval::evaluate_claim` while Lean decides the recognized form during `compare_instances`, any translation bug surfaces immediately on non-abelian test groups such as $S_3$ or $Q_8$.
:::

## Proof Obligation Extraction and Tactic Pipelines

`weyl-lean` supports both automated search (`prove automatically within <budget>`) and explicit literature citations (`axiom cite("...")`, which record `ClaimStatus::Assumed` and propagate as unproved hypotheses). For automated search, the sandbox exposes four MCP tools sharing the `weyl-mcp` protocol and replay log format: `lean_goal_state` inspects remaining proof goals and local hypotheses, `lean_apply_tactic` executes a candidate tactic or block on the active goal and returns updated goals, errors, or timeouts, `lean_search_lemma` queries `WeylLib` and Mathlib by type signature, and `lean_check` runs full-file verification in a fresh Lean process.

Two built-in search policies drive these tools. The recorded policy (`--policy recorded`) replays deterministic recorded tactic scripts for CI regression checks and toolchain upgrades, whereas the portfolio policy (`--policy portfolio`) executes a budgeted sequence of automated pipelines—unfolding algebra definitions via `simp [Ribbon.mul_def, Ribbon.S_def, Ribbon.T_def]`, re-indexing finite sums (`Finset.sum_mul`, `Equiv.mulLeft`), and closing goals with `ring`, `abel`, `field_simp`, and `WeylLib` lemmas (`Ribbon.card_inv_mul_card`)—before falling back to a budgeted LLM tactic proposer.

Every attempt is appended to `<dir>/<theorem>.<claim>.jsonl` with timestamps, goal hashes, tactics, and residual goal states for deterministic replay and human handoff when a budget expires:

```json
{
  "step": 3,
  "theorem": "ssb_boundary",
  "claim": "claim_0",
  "policy": "portfolio",
  "tactic": "simp only [Ribbon.mul_apply, Ribbon.boundary_apply]",
  "elapsed_ms": 42,
  "remaining_goals": 1,
  "status": "ok"
}
```

## String-Diagram SIR Lowering & Metatheory Formalization

Besides finite-group ribbon identities, `weyl-lean` checks string-diagram chains, and `WeylLib` formalizes the metatheory of $\lambda_{\mathrm{Weyl}}$.

### String-Diagram Chains

Implemented across `weylc diagram`, `weyl-egraph::diagram`, and `weyl-lean::diagram`, a theory of string diagrams consists of a signature (objects and generators), rewrite rules, statements, and interpretations. A diagram is stored in layers, each representing a node between wires, with its open hypergraph maintained as a derived view. Only two kinds of step exist: exchanging two layers whose nodes share no wire, and replacing an occurrence of one side of a rule by the other. For a braided signature, the braiding laws (cancellation, naturality in every generator and crossing—and hence Yang–Baxter) are generated as rules. A proof is a list of steps, found automatically or proposed from outside, and always replayed. Every goal that survives the model checks reports the strategy used. Repeated applications of one binary generator are re-bracketed directly, by exchanges and any permitted associativity equation in either orientation; every other goal goes to e-graph search, guided by layer displacement or strand diameter. `--egraph` forces e-graph search. Each step exports as three `calc` lines in Mathlib's `MonoidalCategory` / `BraidedCategory`—regroup with `monoidal`, rewrite with the hypothesis, `whisker_exchange`, or a naturality lemma, and flatten with `monoidal`—and Lean's kernel checks the chain.

```text
$ weylc diagram examples/lagrangian_algebra.wdiag --lean
instance electric: a model (every rule holds exactly)
instance fermionic: NOT a model, it violates comm; not used
theorem inner_swap: PROVED for every braided monoidal category: 3 step(s) using assoc, comm,
                    checked by Lean (axioms: propext, Classical.choice, Quot.sound); holds in electric
  strategy e-graph with strand diameter
      A ⊗ β[A,A] ; mu ⊗ A ; mu
    = A ⊗ β[A,A] ; A ⊗ mu ; mu   [assoc]
    = A ⊗ mu ; mu   [comm]
    = mu ⊗ A ; mu   [← assoc]
theorem false_unit: REFUTED: the two sides differ in the model electric
```

In *instance mode* (`weyl-topo::fusion`), the same diagrams are evaluated exactly over $\mathbb{Q}(\zeta_n)$ in a multiplicity-free braided fusion category given by its $F$ and $R$ symbols (built in: Fibonacci, Ising, semion, $\mathbb{Z}_N$, $D(\mathbb{Z}_N)$; the pentagon and both hexagons are verified before the data is used). Objects may be direct sums of simple objects, so an algebra such as $A = 1 \oplus e$ in the toric code is an interpretation, and a statement is tested in every model before a proof is sought. Not covered are fusion multiplicities, non-abelian $D(G)$ data, and duals (cups and caps) as built-in structure.

### $\lambda_{\mathrm{Weyl}}$ Metatheory <Badge type="warning" text="Draft" />

`weyl/lean/WeylLib/Metatheory.lean` proves, for models of the typing rules, Exact non-interference, soundness of operator typing at every lattice size, the truncation-ideal laws, and preservation under Pauli word rewriting and term-stream merging. The models are not mechanically tied to the Rust rules. [Type System](./type-theory) §8.1 lists the theorems.

## Certificate Checking, Axiom Auditing, and Caching

Whether tactics originate from the built-in portfolio or an LLM proposer, **a proposer’s output never becomes a conclusion on its own**. `Sandbox::check` enforces three strict invariants. First, a fresh Lean 4 process verifies the complete `.lean` artifact from scratch to eliminate any stale interactive state. Second, `#print axioms <theorem_name>` is appended and parsed by `lean::foreign_axioms`, permitting only standard Lean axioms (`propext`, `Classical.choice`, `Quot.sound`) alongside explicitly declared `axiom cite(...)` entries. Third, all escape hatches are forbidden: both `sorry` and `native_decide` are rejected, since `native_decide` would pull the Lean compiler and runtime back into the TCB.

Results are cached under `.lake/weyl-proof-cache/` (override with `WEYL_LEAN_CACHE`, disable with `WEYL_LEAN_NO_CACHE=1`). The key is the SHA-256 of the generated source, the check mode and a library fingerprint. The fingerprint always contains `lean-toolchain`, `lakefile.toml` and `lake-manifest.json`. Which library files it adds depends on the imports:

- If the source imports specific `WeylLib.<Mod>` modules, the fingerprint covers only their transitive `WeylLib` import closure: each module's `.lean` file and its `.olean.hash`. Editing an unrelated module such as `WeylLib/Scaling.lean` therefore does not invalidate the cache, but editing a transitive dependency does.
- If the source imports the umbrella `WeylLib`, or no `WeylLib` module at all, every `WeylLib` file is hashed.

The `lake env` resolution (the `lean` binary, `LEAN_PATH` and `LEAN_SRC_PATH`) is computed once per project and reused. Later checks call `lean` directly instead of spawning `lake` to re-parse the manifests. If the resolution fails, checks fall back to `lake env lean`. A Lean run that exits unsuccessfully without diagnostics is reported as an error, never as a closed goal.

`verify_batch` puts independent generated files with identical imports into one Lean process. Each file is wrapped in a namespace unique to the batch, of the form `WeylBatch_<pid>_<seq>_<i>`, so a file cannot name declarations from another file in the same batch. A file is checked alone in two cases:

- It uses a command whose effect outlives `namespace … end`. These are `attribute`, `macro`, `syntax`, `notation` and the other mixfix commands, `elab`, `initialize`, `export`, `unif_hint`, `set_option`, `declare_syntax_cat` and `register_simp_attr`.
- It mentions `WeylBatch` or `_root_`.

A batch counts only if every theorem in it passes the full audit. Otherwise each file is re-checked alone. Messages that belong to sibling namespaces are dropped, so each file gets only its own diagnostics.

Lean and Mathlib versions are pinned, and nightly CI re-verifies every built-in theorem from scratch.

## End-to-End Example: Lowering `.weyl` to Lean 4

Consider the built-in `ssb_boundary` theorem for spontaneous symmetry-breaking boundaries of quantum doubles $D(G)$:

```weyl
theorem ssb_boundary:
  for all G : finite group,  H : subgroup of G
  define A ≔ 1/|H| Σ_{h₁, h₂ ∈ H} F[h₁, h₂]
  define Ω ≔ 1/|G| Σ_{h ∈ G} F[1, h]
  claim  A A = A
  claim  A Ω = Ω
  claim  S[A] = A   and   T[A] = A
  prove automatically within 2 h
  falsify on G ∈ {S₃, D₄, Q₈, A₄}
```

For the first claim `A A = A`, `weyl-lean` lowers the obligation into the following Lean 4 theorem and verifies the synthesized proof:

```lean
import WeylLib.Ribbon

theorem ssb_boundary_claim_0
    {G : Type} [Group G] [Fintype G] [DecidableEq G]
    (H : Subgroup G) [DecidablePred (· ∈ H)] :
    Ribbon.mul (Ribbon.boundary (K := ℚ) H) (Ribbon.boundary (K := ℚ) H) =
      Ribbon.boundary (K := ℚ) H := by
  ext ⟨g, h⟩
  simp only [Ribbon.mul_apply, Ribbon.boundary_apply]
  by_cases hg : g ∈ H
  · by_cases hh : h ∈ H
    · simp [hg, hh, Finset.sum_filter, H.mul_mem_cancel_left]
      ring
    · simp [hg, hh]
  · simp [hg]

#print axioms ssb_boundary_claim_0
-- 'ssb_boundary_claim_0' depends on axioms: [propext, Classical.choice, Quot.sound]
```

Run the full pipeline or inspect built-in theorems (`modular_relations`, `ssb_boundary`, `twisted_boundary`, and the intentional counterexample `boundary_is_the_vacuum`) from the CLI:

```bash
# List all built-in theorems
weylc theorem

# Prove ssb_boundary with the portfolio policy and log traces
weylc theorem ssb_boundary --policy portfolio --trace-dir target/lean-traces

# Counterexample check: refuted immediately on Z₂ / S₃ in Stage 1 without launching Lean
weylc theorem boundary_is_the_vacuum
```

Universal lattice stabilizer identities (such as `theorem for all G, K : [A_v^K, T_l^K] = 0` in non-abelian quantum doubles) follow the exact same pipeline: Stage 1 falsifies against concrete `GroupQudit<G>` normal forms, and `check_theorem` enforces hard wall-clock and tactic limits via `ProofBudget`:

```rust
pub fn check_theorem(
    project: &LeanProject,
    theorem: &Theorem,
    budget: ProofBudget,
    compare_on: Option<&[&str]>,
    policy_for: &mut dyn FnMut(&str) -> Box<dyn TacticPolicy>,
) -> Result<TheoremStatus, String>
```

If the budget expires before all subgoals close, the pipeline returns `ClaimStatus::Unproved(report)` with the exact remaining Lean goal states and hypotheses preserved for human handoff.

## Lattice-Operator Theorems and `WeylLib`

Theorems about the operators of a lattice model are read by `weylc` itself (`crates/weylc/src/gauge_model.rs`) and go through the same stages with matrices in place of ribbon elements: an operator on configurations `E → G` is a `Matrix (E → G) (E → G) R`, which Lean's kernel can evaluate on a small lattice by `decide +kernel`.

| Weyl | Lean (`WeylLib.Gauge`) |
| --- | --- |
| `\|a⟩⟨b\|` on edge `l` | `Gauge.ketbra l a b` |
| `∏_{l out of v}` / `∏_{l into v}` | `Gauge.prodOut Λ v` / `Gauge.prodInto Λ v` |
| `projector onto holonomy(∂p) = 1` | `Gauge.holProj Λ p` |
| `Σ_p`, `Σ_{v ∈ ∂Λ}`, `Σ_{v ∉ ∂Λ}` | `Gauge.sumAll`, `Gauge.sumOn Λ.bdyV`, `Gauge.sumOff Λ.bdyV` |
| `Σ_{k ∈ K}` | `∑ x : G, if x ∈ K then … else 0` |

A lattice is plain data (`out`, `into : V → List E`, `bdy : P → List (E × Bool)`, boundary sets). Statements that need it to be a real lattice take one hypothesis:

```lean
structure Lattice.WellFormed (Λ : Lattice V E P) : Prop where
  simple : ∀ v, Λ.SimpleAt v          -- no edge listed twice at a vertex
  apart  : ∀ v w, v ≠ w → Λ.Apart v w -- an edge has one source and one target
  closed : ∀ v p, Λ.ClosedAt v p      -- the path around every plaquette is closed
```

The hypothesis is emitted only when the statement needs it. The kernel checks it on the lattice it computes on, and every comparison file asks Lean to prove `lat.WellFormed` for the comparison lattice.

These statements about the quantum double with a boundary of type $K$ (`examples/quantum_double_boundary.weyl`) are proved from `.weyl` source for every finite group, subgroup and well-formed lattice, after falsification and Lean agreement on $\mathbb{Z}_2$, $S_3$, $D_4$:

| Statement | Lean lemma closing it |
| --- | --- |
| `[A_v^K, T_l^K] = 0` | `Gauge.left_commute_diag`, `Gauge.right_commute_diag` |
| `[A_v, B_p] = 0`, `[A_v^K, B_p] = 0` | `Gauge.vertexOp_commute_holProj` |
| `[B_p, B_q] = 0` | `Gauge.holProj_commute` |
| `[A_v, A_w] = 0`, `[A_v^K, A_w^K] = 0` | `Gauge.vertexOp_commute` (and `rfl` at `v = w`) |
| `[B_p, T_l^K] = 0` | `Gauge.holProj_commute_diag` |
| `[T_l^K, T_m^K] = 0` | `Gauge.diag_commute_diag` |
| `A_v^g · A_v^h = A_v^{g h}` | `Gauge.vertexOp_mul` |

::: warning Limits
The two-sided comparison runs only on tiny lattices—the smallest cylinder for $\mathbb{Z}_2$, and one vertex with a loop edge and one plaquette for groups of order 3 to 8—with larger groups reported as skipped. In addition, `[A_v, T_l^K] = 0` and `[A_v, A_w^K] = 0` hold only for a bulk vertex `v`; because a theorem statement cannot restrict a free index to `v ∉ ∂Λ`, the claim `all terms of H commute` is reported as checked on instances rather than proved in general. Finally, proofs are recorded scripts tried before the portfolio search, and a recorded script carries no special authority: it is a proposal like any other, and only Lean's kernel decides.
:::

`WeylLib` also holds theorems that are not reachable from surface syntax:

| File | Content |
| --- | --- |
| `BoundaryDisk.lean` | `sector_character` gives the character formula for a disk boundary sector |
| `Condensation.lean` | `compression_injective` and `channel_dimension` address endpoint operator compression and the dimension of the condensation channel space |
| `DoubleFusion.lean` | `decomposition` splits a finite-dimensional representation of the quantum double into a direct sum of simple subrepresentations |
| `Twisted.lean` | For every abelian $H$ and 2-cocycle $\mu$, the twisted boundary element satisfies the four boundary conditions (`twisted_boundary`, reachable as a built-in theorem) |
| `DoubleCoset.lean` | `Sectors.card_sectors`: $\lvert K\backslash G/K\rvert \cdot \lvert K\rvert^2$ counts the triples $(a, b, v)$ with $a v b^{-1} = v$ (Burnside) |
| `Duality.lean` | Creating/probing duality for character-valued closed ribbons (traced over internal indices) of $D(G)$ anyons for every finite group: $P^a = \tfrac{\dim a}{\lvert G\rvert} S[M^a]$, $S[M^a] = \sum_b S_{ba} M^b$, and $M^a = \lvert G\rvert \sum_b \overline{S_{ab}}\, P^b / \dim b$ |

`Duality.lean` proves the traced identities using `DoubleCharacters`, an abstract interface that includes column orthogonality. `CentralizerCharacters.toDouble` constructs an instance by deriving column orthogonality from row-orthonormal centralizer character tables. The first inverse formula printed in Eq. (68) has an extra factor of $\lvert G\rvert$. Its right-hand side $\lvert G\rvert \sum_b \overline{S_{ab}}\, S[M^b]$ equals $\lvert G\rvert\,M^a$, so the printed equality holds only for the trivial group.

::: tip Strict Boundary with the Error Lattice
`weyl-lean` accepts only `Exact`-grade propositions; any term carrying `Trunc` or `Epi` is rejected by the type checker before reaching `theorem`. Passing Stage 1 falsification never promotes “holds on $\{S_3, D_4, Q_8, A_4\}$” into a universal theorem—only a Stage 4 Lean kernel certificate confers universal validity.
:::
