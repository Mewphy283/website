---
title: Boundary Theories, Symmetry Breaking & Tensor Networks
description: Gapped boundaries classified by subgroup-cocycle pairs (K, ω), non-Abelian D(G) ribbon consistency equations, bulk-to-boundary functors, domain walls via folding, and MPO/PEPS virtual-symmetry representations in Weyl.
group: Condensed Matter Physics
subgroup: Boundaries & Symmetries
order: 8
---

Gapped boundaries of 2+1D topologically ordered phases are far richer than mere lattice truncations: they encode spontaneous symmetry breaking (SSB), projective representations, and module categories over the bulk fusion category. Weyl treats gapped boundaries, domain walls, and ribbon-algebra consistency conditions as first-class typed constructs—spanning from Abelian rough/smooth Toric Code terminations to non-Abelian Kitaev quantum doubles $D(G)$ and MPO-symmetric tensor network representations.

## Classification of Gapped Boundaries: $(K, \omega)$ and Lagrangian Algebras

Gapped boundaries to vacuum of the untwisted quantum double $D(G) \simeq \mathcal{Z}(\mathrm{Vec}_G)$ are classified by pairs $(K,[\omega])$ up to simultaneous $G$-conjugation. Here $K \le G$ and $[\omega] \in H^2(K,U(1))$. Once we choose a representative $K$ of a subgroup conjugacy class, the normalizer $N_G(K)$ still acts on the cohomology classes. Each orbit gives one label.

Each label determines an indecomposable $\mathrm{Vec}_G$-module category $\mathcal{M}(K,\omega)$ and a **Lagrangian algebra** $\mathcal{A}(K,\omega)$ in $D(G)$. Its underlying object decomposes as $\bigoplus_a n_a(K,\omega)\,a$ with $\sum_a n_a d_a=|G|$. The multiplicities describe this decomposition. The algebra also carries multiplication and unit morphisms. See [Davydov–Simmons, Corollary 2.21 and §3](https://arxiv.org/abs/1603.04650).

| Bulk Phase $D(G)$ | Subgroup $K$ | $H^2(K, U(1))$ | Underlying Object of $\mathcal{A}(K, \omega)$ or Number of Algebras | Physical Boundary Type |
| --- | --- | --- | --- | --- |
| $D(\mathbb{Z}_2)$ | $K = \{1\}$ | Trivial | $1 \oplus e$ | Rough (pure electric charge condensate, $\mathbb{Z}_2 \to \{1\}$ SSB) |
| $D(\mathbb{Z}_2)$ | $K = \mathbb{Z}_2$ | Trivial | $1 \oplus m$ | Smooth (pure magnetic flux condensate, unbroken $\mathbb{Z}_2$) |
| $D(S_3)$ | $\{1\}, \mathbb{Z}_2, \mathbb{Z}_3, S_3$ | All trivial | 4 algebras of dimension $6$ | Pure electric, mixed (partial SSB), mixed, pure magnetic, respectively |
| $D(\mathbb{Z}_2 \times \mathbb{Z}_2)$ | $K = \mathbb{Z}_2 \times \mathbb{Z}_2$ | $\mathbb{Z}_2$ ($\omega_0, \omega_1$) | 2 distinct algebras for same $K$ | Trivial vs. twisted cluster-state SPT boundary |

On a finite cylinder with left boundary $(K, \omega)$ and right boundary $(K', \omega')$, the ground-state degeneracy is determined directly by the inner product of Lagrangian multiplicity vectors:

$$\mathrm{GSD}(K, \omega;\, K', \omega') = \sum_{a \in \mathcal{I}} n_a(K, \omega) \, n_a(K', \omega').$$

For trivial boundary cocycles ($\omega = \omega' = 1$), each double coset contributes one state per irreducible representation of its stabilizer.

$$\mathrm{GSD}_{\mathrm{cyl}}(K,K') = \sum_{[x]\in K\backslash G/K'} \left|\operatorname{Irr}(K\cap xK'x^{-1})\right|.$$

Equivalently, count conjugacy classes in each stabilizer. Restricting to trivial holonomy ($h=e$) keeps just the identity class in each, giving $|K\backslash G/K'|$. The full cylinder degeneracy is strictly larger whenever any stabilizer is nontrivial.

## Rough vs. Smooth Boundaries of the Toric Code

In `examples/toric_boundary.weyl`, the bottom boundary $\partial \Lambda$ at $y = 0$ carries dangling edges $d_i$ with three-body boundary plaquettes $P_i = \sigma^z_{d_i}\sigma^z_{h_i}\sigma^z_{d_{i+1}}$, while the top boundary $\partial_{\mathrm{top}}$ at $y = W$ has no dangling edges and retains three-body truncated stars $A_{i,W} = \sigma^x_{h_{i-1,W}}\sigma^x_{h_{i,W}}\sigma^x_{u_{i,W-1}}$:

```weyl
define P_i ≔ σᶻ_{d_i} σᶻ_{h_i} σᶻ_{d_{i+1}}   for i ∈ cells(∂Λ)
define H₀  ≔ − J Σ_v A_v − J Σ_p B_p − Σ_i P_i
define V   ≔ − x Σ_i σˣ_{d_i} − κ₁ Σ_i σᶻ_{d_i} − κ₂ Σ_i σᶻ_{h_i}

claim  ∂Λ condenses {1, e}   at x = 0, κ₁ = 0, κ₂ = 0
claim  ∂top condenses {1, m} at x = 0, κ₁ = 0, κ₂ = 0
```

At $x = \kappa_1 = \kappa_2 = 0$, a single $\sigma^z_{d_i}$ creates one bulk $e$-anyon at $v_{i,0}$ while commuting with all $P_i$ and $B_p$, proving that $e$ condenses on $\partial \Lambda$. Turning on $-x \sum_i \sigma^x_{d_i}$ drives a boundary phase transition along the 1D transverse-field Ising line $H_\partial = -\sum_i \tau^x_{i+1/2} - x \sum_i \tau^z_{i-1/2}\tau^z_{i+1/2}$ from the rough ($e$-condensed) fixed point at $x = 0$ to the smooth ($m$-condensed) fixed point as $x \to \infty$, with exact Kramers–Wannier self-duality at $x = 1$.

## Non-Abelian Boundaries of Quantum Double $D(G)$

For a non-Abelian finite group $G$, each lattice edge carries a group-algebra qudit $\mathbb{C}[G]$ (`Qudit<G>`) with basis $\{|g\rangle : g \in G\}$. Left/right regular shifts $L_+^g |h\rangle = |gh\rangle$, $L_-^g |h\rangle = |hg^{-1}\rangle$, and diagonal projectors $T^h = |h\rangle\langle h|$ do **not** satisfy pure-phase commutation ($L_+^g T^h = T^{gh} L_+^g$). `weyl-types` therefore assigns them `Ungraded` algebra kind (`GroupQudit<G>`) with canonical single-site normal form $\sum_{h,k \in G} c_{h,k} L_+^h T^k$ over $\mathbb{Q}(\zeta_{\exp(G)})$, obeying the $O(1)$ generalized-permutation multiplication and adjoint rules:

$$(L_+^h T^k)(L_+^{h'} T^{k'}) = \delta_{k,\, h' k'} \, L_+^{h h'} T^{k'}, \qquad (L_+^h)^\dagger = L_+^{h^{-1}}, \qquad (T^k)^\dagger = T^k.$$

When $G$ is Abelian, the compiler automatically degrades `GroupQudit<G>` to the graded $\Gamma = G \times \hat{G}$ fast path (for $G = \mathbb{Z}_2$, the built-in isomorphism $L_+^{-1} = \sigma^x$, $T^{+1} - T^{-1} = \sigma^z$ cross-checks `Qudit<ℤ₂>` directly against `Qubit`).

### Microscopic Commuting-Projector Boundary (`quantum_double_boundary.weyl`)

```weyl
model  quantum double D(G) with a gapped boundary of type K

given  G : finite group
given  K : subgroup of G
given  Λ : oriented square lattice on a half-plane,   ∂Λ : boundary of Λ at y = 0
given  |g⟩ : basis of ℂ[G] on edges(Λ)                for g ∈ G

define L₊^g ≔ Σ_{h ∈ G} |g h⟩⟨h|
define L₋^g ≔ Σ_{h ∈ G} |h g⁻¹⟩⟨h|
define T^h  ≔ |h⟩⟨h|

define A_v^g ≔ ∏_{l out of v} L₊^g_l · ∏_{l into v} L₋^g_l
define A_v   ≔ 1/|G| Σ_{g ∈ G} A_v^g
define B_p   ≔ projector onto holonomy(∂p) = 1

define A_v^K ≔ 1/|K| Σ_{k ∈ K} A_v^k                  for v ∈ vertices(∂Λ)
define T_l^K ≔ Σ_{k ∈ K} T^k_l                        for l ∈ edges(∂Λ)

define H ≔ − Σ_{v ∉ ∂Λ} A_v − Σ_p B_p − Σ_{v ∈ ∂Λ} A_v^K − Σ_{l ∈ ∂Λ} T_l^K

claim  A_v^g : unitary,  and  g ↦ A_v^g : representation of G
claim  A_v, B_p, A_v^K, T_l^K : projector
claim  all terms of H commute

given  𝒞 : topological order D(G)
claim  ∂Λ condenses 𝒜(K) : Lagrangian algebra of 𝒞
claim  dim ground space on a cylinder with boundaries K, K′ = Σ_a n_a(K) n_a(K′)

check  all claims for G = S₃, K ∈ subgroups(S₃)
theorem for all G, K :  [A_v^K, T_l^K] = 0
        falsify on G ∈ {ℤ₂, S₃, D₄}
```

When a model defines several Hamiltonians, append `under H` to a condensation or cylinder claim to select its microscopic boundary terms. For example, `claim ∂Λ condenses 𝒜(K) : Lagrangian algebra of 𝒞 under H` selects the Hamiltonian above.

### Solving Ribbon Consistency Conditions (`ribbon_boundary.weyl`)

`Ribbon(G)` uses fixed-flux multiplication by default. When two basis elements have the same flux, their product keeps that flux and multiplies the second labels in order. Different fluxes give zero. The equations below impose idempotence, vacuum preservation and modular invariance.

```weyl
model  boundaries of the quantum double D(G) from the consistency conditions

given  G : finite group
given  a : unknown coefficients of Ribbon(G)

solve for a such that  a a = a,  a Ω = Ω,  S[a] = a,  T[a] = a   modulo G   for G ∈ {ℤ₂, S₃}
```

`modulo G` groups conjugate solutions into orbits. For example, the three order-two subgroups of S₃ are conjugate and can give distinct projectors. Solver completeness applies only to the equations listed.

### Fixed flux and endpoint composition

Run `weylc run examples/ribbon_composition.weyl` to apply the same subgroup projector `A[K]` with two products. For an order-two subgroup K of S₃, the coefficient of `F[g,t]` in the fixed-flux result `p` is nonzero when g ∈ K. In the endpoint result `q` the condition is t⁻¹gt ∈ K. Compare the coefficients before projecting onto the torus ground space, where `ground[p] = ground[q]`.

### Concrete $D(S_3)$ Cylinder Degeneracy Matrix

For the four boundary types of $D(S_3)$, take the dot product of the multiplicity vectors of the objects in the column headings to obtain $\mathrm{GSD}_{\mathrm{cyl}}(K,K') = \sum_a n_a(K)n_a(K')$.

| Left $K$ \ Right $K'$ | $\{1\}$ ($1 \oplus B \oplus 2C$) | $\mathbb{Z}_2$ ($1 \oplus C \oplus D$) | $\mathbb{Z}_3$ ($1 \oplus B \oplus 2F$) | $S_3$ ($1 \oplus D \oplus F$) |
| --- | --- | --- | --- | --- |
| $\{1\}$ | $6$ | $3$ | $2$ | $1$ |
| $\mathbb{Z}_2$ | $3$ | $3$ | $1$ | $2$ |
| $\mathbb{Z}_3$ | $2$ | $1$ | $6$ | $3$ |
| $S_3$ | $1$ | $2$ | $3$ | $3$ |

The diagonal is $(6,3,6,3)$. Counting only double cosets gives $(6,2,2,1)$. For instance, with $S_3$ at both ends the single double coset has stabilizer $S_3$, which has three irreducible representations.

## Bulk-to-Boundary Functors & Domain Walls (Folding Trick)

When a bulk anyon $a \in \mathcal{C}$ approaches a gapped boundary $\partial \Lambda$ labeled by $\mathcal{A}$, it maps via the **bulk-to-boundary condensation functor**

$$F_{\mathcal{A}} : \mathcal{C} \longrightarrow \mathcal{C}_{\mathcal{A}} \simeq \mathrm{Fun}_{\mathrm{Vec}_G}(\mathcal{M}, \mathcal{M}),$$

where $\mathcal{C}_{\mathcal{A}}$ is the fusion category of boundary excitations. For $D(G)$, the boundary with $K = \{1\}$ gives $\mathcal{C}_{\mathcal{A}} \simeq \mathrm{Vec}_G$. The boundary with $K = G$ and trivial twist gives $\mathcal{C}_{\mathcal{A}} \simeq \mathrm{Rep}(G)$. The trivial boundary excitation $\mathbf{1}_\partial$ occurs in $F_{\mathcal{A}}(a)$ with multiplicity $n_a$, so an anyon $a$ with $n_a > 0$ can terminate at the boundary.

### Transparent & Non-Invertible Domain Walls via Folding

A 1+1D gapped domain wall between two 2+1D topological phases $\mathcal{C}_1$ and $\mathcal{C}_2$ is classified by folding the plane along the wall into a single gapped boundary of the stacked phase $\mathcal{C}_1 \boxtimes \overline{\mathcal{C}}_2$ (where $\overline{\mathcal{C}}_2$ has conjugated spins $\bar{\theta}_a = \theta_a^*$):

```weyl
-- Folding trick: domain walls between D(ℤ₂) and D(ℤ₂) are Lagrangian algebras of D(ℤ₂) ⊠ D(ℤ₂)
define 𝒲_triv ≔ {1, e₁e₂, m₁m₂, f₁f₂}         -- trivial identity wall
define 𝒲_em   ≔ {1, e₁m₂, m₁e₂, f₁f₂}         -- invertible e ↔ m duality wall
define 𝒲_ee   ≔ {1, e₁, e₂, e₁e₂}             -- non-invertible factorized rough–rough wall
claim  𝒲_em : Lagrangian algebra of D(ℤ₂) ⊠ D(ℤ₂)
```

In $D(\mathbb{Z}_2) \boxtimes D(\mathbb{Z}_2)$, `weyl-topo` enumerates all 6 Lagrangian subgroups: 2 invertible walls (identity and $e \leftrightarrow m$ swap) and 4 non-invertible factorized walls ($\{e, m\} \times \{e, m\}$).

## MPO & PEPS Virtual-Symmetry Representations & LU Witnesses

In the tensor-network formulation of 2+1D topological order, fixed-point ground states are **$G$-injective** (or more generally **MPO-injective**) Projected Entangled Pair States (PEPS). A bulk PEPS tensor $A^s_{\alpha\beta\gamma\delta}$ satisfies the **MPO pulling-through condition** for a matrix product operator $O_g$ acting on virtual indices:

$$\sum_{\alpha'\beta'} (O_g)_{\alpha\beta,\alpha'\beta'} A^s_{\alpha'\beta'\gamma\delta} = \sum_{\gamma'\delta'} A^s_{\alpha\beta\gamma'\delta'} (O_g)_{\gamma'\delta',\gamma\delta},$$

where the virtual symmetry algebra is $\mathbb{C}[G]$ for untwisted $D(G)$ (or the twisted group algebra / fusion category MPO algebra for general string-net models).

Terminating the PEPS on a gapped boundary $(K, \omega)$ attaches a 1D boundary Matrix Product State (MPS) whose virtual bond transforms as a projective representation of $K$ with 2-cocycle $\omega$, realizing the boundary module category directly at the tensor level. For trivial cocycles on both cylinder boundaries $K$ and $K'$, the unweighted count of gauge orbits of flat pairs $(x, h)$ gives the full $D(G)$ cylinder degeneracy (including stabilizer sectors), while restricting to $h = e$ isolates the double-coset rank $|K \backslash G / K'|$.

`weyl-topo` implements sparse typed-leg exact tensors over $\mathbb{Q}(\zeta_n)$ (`tensor.rs`, `peps.rs`, `lu.rs`), closing the full loop across string-net Hamiltonians, $H^3$ cohomology, and finite-depth local unitary (LU) witnesses (`examples/string_net_peps_mpo.weyl`):

```weyl
define A, O       ≔ StringNetPEPS(Fibonacci)
define A_ds, O_ds ≔ StringNetPEPS(Vec_ℤ₂^ω)
define A_g        ≔ GInjectivePEPS(S₃)

claim O[τ] pulls through A
claim O_a O_b = Σ_c N_ab^c O_c
claim PEPS(Fibonacci) is ground state of LevinWen(Fibonacci, Λ)
claim class of MPO(Vec_ℤ₂^ω) in H³(ℤ₂, U(1)) = [1]
claim A_g : G-injective

define U ≔ LUCircuit([H(0), H(1)]; [CNOT(0,1)])
claim  U : depth 2 unitary
claim  U Z(0) U† = X(0) * X(1)
claim  D(ℤ₂) ≁_LU D^ω(ℤ₂)
```

When an MPO fails pulling-through (`examples/peps_pulling_through_invalid.weyl`), `weylc check` rejects it with **E0373** and reports the exact failing leg names, index coordinates, and `lhs` / `rhs` amplitudes. For finite-depth LU equivalence, `LUCircuit` verifies disjoint layer supports, exact unitarity (or $\eta$-unitarity via $\eta^{-1} B^\dagger \eta$), and layer-by-layer conjugation $U H_0 U^\dagger = H_1$, while LU non-equivalence (`≁_LU`) is separated by exact invariants (torus GSD, modular $T$-spectrum, and $H^3$ class).

## How Weyl Verifies Boundary Hamiltonians

For both Abelian stabilizer boundaries and non-Abelian `Qudit<G>` boundaries, Weyl runs three static verification passes before any numerical or perturbative step:

| Check | Rule / Pass | Mechanism | Diagnostic on Failure |
| --- | --- | --- | --- |
| Hermiticity & locality | `T-Ham` | Checks $c_{h,k} = \overline{c_{h^{-1}, hk}}$ in `GroupQudit<G>` normal form; diameter $\le R_{\max}$ | `E0301` (non-Hermitian), `E0201` (non-local) |
| Commuting projectors | `T-Comm` | Exact commutator $[a, b] = 0$ on overlap $s$ in $O(\|G\|^{2s})$ time (independent of $L$); checks $P^2 = P$ | `E0413` (non-commuting $H_0$), `E0371` (`Ungraded` mismatch) |
| Boundary excitation fusion | `T-Bdy` | Computes absorbed multiplicity vector $n^\partial_a$ from boundary ribbon quotient module vs. constructive $(K, \omega)$ table | `E0372` (invalid `LagAlg`), `E0373` (microscopic $n^\partial \neq n$) |

If `K` is the only declared subgroup and a condensation claim uses `𝒜(J)`, `gauge_model` emits the following `E0372` message.

```text
error[E0372]: `J` is not a declared subgroup, so `𝒜(J)` is not one of the algebras built from (H, ω)
```

Dimension provides a separate check. In $D(S_3)$ the object $1 \oplus 2B \oplus C \oplus D$ has dimension $1+2\cdot 1+2+3=8$, exceeding the required Lagrangian dimension of $6$.

::: tip Finite Check + General Proof Pipeline
In `quantum_double_boundary.weyl`, `check all claims for G = S₃, K ∈ subgroups(S₃)` verifies every projector, commutator, and cylinder GSD on the concrete group $S_3$ in `weyl-topo` + `weyl-canonical`, while `theorem for all G, K : [A_v^K, T_l^K] = 0` first runs bounded falsification on $\{ \mathbb{Z}_2, S_3, D_4 \}$ and then dispatches the universally quantified identity to the Lean 4 theorem backend.
:::
