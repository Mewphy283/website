---
title: Categorical Combinators & Condensation
description: Modular tensor categories, Drinfeld centers, Lagrangian algebras, and high-level categorical combinators (`gauge`, `condense`, `dual`, `stack`, `couple`) in Weyl.
group: Condensed Matter Physics
subgroup: Topological Order
order: 5
---

In 2+1D topologically ordered phases, microscopic lattice Hamiltonians—whether $\mathbb{Z}_2$ Toric Code stars and plaquettes or Kitaev quantum doubles $D(G)$—encode an emergent **unitary modular tensor category (UMTC)** $\mathcal{C}$. Hand-writing microscopic local terms while manually tracking anyon fusion, braiding phases, and boundary condensation is error-prone and obscures duality structure.

Weyl bridges the macroscopic categorical layer and the microscopic lattice layer through **categorical combinators** (`gauge`, `condense`, `dual`, `stack`, `couple`) that operate directly on models and topological orders. Every combinator lowers deterministically to core lattice operators, and the type checker independently verifies consistency between the categorical type and the lowered microscopic normal form.

## Modular Tensor Categories & Drinfeld Centers in `weyl-topo`

A 2+1D bosonic topological order is represented in `weyl-topo` by its modular data $(\mathcal{I}, N_{ab}^c, F, R, S, T)$, where $\mathcal{I}$ is the finite set of simple anyon types, $N_{ab}^c \in \mathbb{N}$ are the fusion multiplicities in the fusion ring

$$a \times b = \bigoplus_{c \in \mathcal{I}} N_{ab}^c \, c, \qquad d_a d_b = \sum_{c \in \mathcal{I}} N_{ab}^c d_c, \qquad \mathcal{D} = \sqrt{\sum_{a \in \mathcal{I}} d_a^2},$$

and $S, T$ are the modular matrices satisfying unitarity, $T_{ab} = \theta_a \delta_{ab}$, and the Verlinde / modular relations $(ST)^3 = \Theta S^2$ (with chiral central charge phase $\Theta = \mathcal{D}^{-1}\sum_a d_a^2 \theta_a = 1$ for non-chiral doubles).

### Pre-Metric Groups vs. Non-Abelian Quantum Doubles

`weyl-topo` specializes the representation by algebraic structure to avoid unnecessary $F/R$-symbol overhead when exact group-theoretic formulas exist:

| Regime | Weyl Representation | Anyon Labels | Quantum Dimension $d_a$ | Exact Arithmetic Field |
| --- | --- | --- | --- | --- |
| Abelian $D(G)$ | Pre-metric group $(A, \theta)$, $A = G \times \hat{G}$ | $(g, \chi) \in G \times \hat{G}$ | $1$ | $\mathbb{Q}(\zeta_{\exp(G)})$ |
| Non-Abelian $D(G) \simeq \mathcal{Z}(\mathrm{Vec}_G)$ | Conjugacy classes & centralizer irreps | $([C], \pi \in \mathrm{Irr}(Z_G(r_C)))$ | $\|C\| \cdot \dim \pi$ | $\mathbb{Q}(\zeta_{\exp(G)})$ |
| Twisted $D^\omega(G) \simeq \mathcal{Z}(\mathrm{Vec}_G^\omega)$ | 3-cocycle $\omega \in H^3(G, U(1))$ | Projective centralizer irreps | $\|C\| \cdot \dim \pi_\omega$ | $\mathbb{Q}(\zeta_n)$ |
| General UMTC | Explicit $(N_{ab}^c, F_{d}^{abc}, R_c^{ab})$ | Finite index set $\mathcal{I}$ | Perron–Frobenius eigenvalue | Number field / cyclotomic |

For an Abelian quantum double $D(G)$, the topological spin and mutual braiding phase are generated automatically from $G$:

$$\theta(g, \chi) = \chi(g), \qquad M\big((g_1, \chi_1), (g_2, \chi_2)\big) = \frac{\theta(g_1 g_2, \chi_1 \chi_2)}{\theta(g_1, \chi_1)\theta(g_2, \chi_2)} = \chi_1(g_2)\chi_2(g_1).$$

For a non-Abelian finite group $G$ (such as $S_3$), the Drinfeld center $\mathcal{Z}(\mathrm{Vec}_G)$ has simple objects labeled by pairs $(C, \pi)$ where $C \subset G$ is a conjugacy class with representative $r_C$ and $\pi$ is an irreducible representation of the centralizer $Z_G(r_C)$. The modular $S$- and $T$-matrices are computed over the cyclotomic field $\mathbb{Q}(\zeta_{\exp(G)})$:

$$T_{(C,\pi),(C',\pi')} = \delta_{C,C'}\delta_{\pi,\pi'} \frac{\chi_\pi(r_C)}{\dim \pi}, \qquad S_{(C,\pi),(C',\pi')} = \frac{1}{|G|} \sum_{\substack{g \in C,\, h \in C' \\ gh = hg}} \overline{\chi_\pi(x_g^{-1} h x_g)} \, \overline{\chi_{\pi'}(x_h^{-1} g x_h)},$$

where $x_g r_C x_g^{-1} = g$. For $D(S_3)$, $|S_3| = 6$ yields 8 anyons ($A, B, C, D, E, F, G, H$ in Beigi–Shor–Whalen notation) with quantum dimensions $\{1, 1, 2, 3, 3, 2, 2, 2\}$ and total quantum dimension $\mathcal{D} = \sqrt{1+1+4+9+9+4+4+4} = 6 = |S_3|$.

## Finite Honeycomb String Nets

`examples/fibonacci_string_net.weyl` constructs the Levin–Wen Hamiltonian from
the verified Fibonacci fusion data:

```weyl
given  𝒞 : fusion category Fibonacci
given  Λ : honeycomb lattice on a torus (circumference 2, height 2)
given  q : StringNet<𝒞> on edges(Λ)
define H ≔ LevinWen(𝒞, Λ)

claim  H : Hermitian
claim  all terms of H commute
claim  dim ground space of H = 4
```

`weylc run examples/fibonacci_string_net.weyl` contracts six F-symbols for each
loop insertion, includes the six vertex projectors, and forms
$B_p=\sum_s d_s B_p^s/\sum_s d_s d_{\bar s}$ (with $d_s = 1/F^{s\bar s s}_s[1,1]$).
It checks idempotency and Hermiticity in each fixed outer-leg sector, checks
adjacent plaquettes on their 19-edge union, and computes the torus ground-space
dimension as $\operatorname{tr}(\prod_v Q_v\prod_p B_p)$. The Fibonacci example
gives 4 from 175 fusion-admissible torus states; the unwrapped adjacent patch
has 7,985 admissible configurations.

All coefficients remain in $\mathbb Q(\zeta_{10})$. For the supplied Fibonacci
vertex normalization, the diagonal metric is
$\eta_I=\phi^{\lfloor N_{\tau\tau\tau}(I)/2\rfloor}$. The parity of
$N_{\tau\tau\tau}$ is constant within a fixed exterior sector, so removing its
common square-root factor preserves the inner product relation. The compiler
checks $\eta_I(B_p)_{IJ}=\overline{(B_p)_{JI}}\eta_J$ entrywise.
`MatrixUnitOp::config_metric_defect` checks this configuration weight and
reports the first failing matrix element; `is_metric_hermitian` retains the
factorized local metric interface.

The finite workflow also accepts `fusion category Vec(ℤ₂)` and `Vec(ℤ₃)` with
oriented, possibly non-self-dual labels. Its explicit-sector budget is three
simple labels, and torus calculations are bounded by 24 edges and two million
unconstrained configurations. The Vec(ℤ₂) projected plaquette and vertex terms
are independently compared with the dual-lattice quantum-double operators.

`examples/fibonacci_string_net_invalid.weyl` changes one F-symbol. `weylc check`
rejects it with **E0370**, naming the failed pentagon before any Hamiltonian is
expanded. A wrong ground-space claim is rejected with **E0340**.

## Group Cohomology $H^3 / H^4$, Twisted Doubles $D^\omega(G)$, and SPT Models

`weyl-topo` computes exact finite-group cohomology $H^n(G, U(1))$ (including $H^3$ and $H^4$) using arbitrary-precision `BigInt` Smith Normal Form on the bar resolution, alongside explicit closed-form generators for cyclic groups and finite abelian direct products. From any 3-cocycle $\omega \in H^3(G, U(1))$:

- **Twisted Quantum Double $D^\omega(G)$**: computes slant-product 2-cocycles $\tau_g \omega$ on centralizers $Z_G(g)$, extracts $\tau_g \omega$-projective irreducible characters via the central extension $\tilde{Z}_G(g)$, and verifies the exact twisted modular $S, T$ matrices and Verlinde fusion ring in $\mathbb{Q}(\zeta_N)$ (e.g. Double Semion $D^\omega(\mathbb{Z}_2)$ with $T = \{1, 1, i, -i\}$ and all 6 classes of $D^\omega(S_3)$ for $H^3(S_3, U(1)) \cong \mathbb{Z}_6$). The microscopic lattice Hamiltonian is automatically expanded by feeding $\mathrm{Vec}_G^\omega$ into the honeycomb string-net engine.
- **Group-Cohomology SPT & Anomalous Edge Symmetry**: `SPT(G, ω)` constructs commuting Hermitian fixed-point projectors on a closed triangulated sphere ($\mathrm{GSD} = 1$) with on-site bulk symmetry $U_g$ satisfying $[U_g, H] = 0$ and $U_g U_h = U_{gh}$, while `EdgeSymmetry(ω, n)` derives the non-on-site 1D boundary symmetry $U_g|h\rangle = \prod_i \omega(g, h_i, h_i^{-1} h_{i+1}) |gh\rangle$ directly from $\omega$ (yielding the CZX edge action for $G = \mathbb{Z}_2$).
- **Cohomology Equivalence & Boundary Obstructions**: `claim ω ~ ω'` checks exact cohomology equivalence (rejecting inequivalent classes with **E0350**), and boundary admissibility checks $\omega|_K = d\psi$ (rejecting obstructed subgroups such as $K = \mathbb{Z}_2$ on Double Semion with **E0372**, as in `examples/double_semion_invalid_boundary.weyl`).

```weyl
-- examples/double_semion_czx.weyl
ω ≔ generator 1 of H³(ℤ₂, U(1))
𝒞 ≔ D^ω(ℤ₂)
define K ≔ {1}
define H_dw  ≔ LevinWen(Vec_ℤ₂^ω, Λ)
define H_spt ≔ SPT(ℤ₂, ω)
define U_edge ≔ EdgeSymmetry(ω, 4)
define ψ ≔ trivialization of ω on K

claim boundary K admissible for D^ω(ℤ₂)
claim ∂Λ condenses (K, ψ)
claim dim ground space of H_dw = 4
claim dim ground space of H_spt = 1
```

## Categorical Combinators in Weyl

Weyl provides five orthogonal combinators that compose both Hamiltonians and topological orders (`weyl-types` + `weyl-topo`):

| Combinator | Physical Operation | Lowering Target | Static Preconditions |
| --- | --- | --- | --- |
| `stack(M₁, M₂)` / `M₁ ⊠ M₂` | Uncoupled stacking (Deligne product) | $\mathcal{H}_1 \otimes \mathcal{H}_2$, $H_1 + H_2$ | Shared lattice $\Lambda$ |
| `couple M₁, M₂ by V` | Inter-layer interaction | $H_1 + H_2 + V$ | $V$ Hermitian & local; symmetry reduced to $\mathrm{Stab}(V)$ |
| `gauge G in M` | Minimal coupling of 0-form symmetry $G$ | Edge gauge DOFs + Gauss law + flux term | $G$ on-site, exact, anomaly-free ($\omega = 1$) |
| `condense 𝒜 in 𝒞` | Anyon condensation $\mathcal{C} \to \mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}$ | Deconfined quotient category | $\mathcal{A}$ is a condensable bosonic algebra |
| `dual of M under D` | Bond-algebra isomorphism (e.g. KW, $e \leftrightarrow m$) | Term-wise canonical image | Every term of $M$ lies in $\mathrm{dom}(D)$ |

`dual of … under D` has two typing rules. **Dual** applies when the operand is a model with bulk terms (e.g. `dual of TC under EM(Λ)` on a torus): the result is a `Model` whose topological order and fixed point are mapped by $D$. **Dual-Op** applies when the operand is a general element of the bond algebra of $D$ (e.g. the boundary chain `R + x S` under `KW(∂Λ)`): the result is the dual `Op`, which states no fixed-point topological order and is not registered as a model. Both rules require every term to lie in $\mathrm{dom}(D)$. The expansion is checked against the rule's conclusion by Theorem 6 in either case. A self-duality claim such as `dual of (R + x S) under KW(∂Λ) = S + x R` is an Exact equation decided by ClaimEq.

Besides the built-in `KW(∂Λ)` and `EM(Λ)`, a duality $\mathrm{Duality}(\mathfrak{B} \to \mathfrak{B}')$ can be declared by listing its generators and their images:

```weyl
define P_i ≔ σᶻ_{d_i} σᶻ_{h_i} σᶻ_{d_{i+1}}  for i ∈ cells(∂Λ)
define K   ≔ duality P_i ↦ σˣ_{d_{i+1}}, σˣ_{d_i} ↦ P_i  for i ∈ cells(∂Λ)
define Hd  ≔ dual of (Σ_i P_i + x Σ_i σˣ_{d_i}) under K
claim  Hd = Σ_i σˣ_{d_i} + x Σ_i P_i
```

Each generator and each image is a single Pauli string, and $\mathfrak{B}$ is generated by all translates over the index domain. The elaborator checks that `K` is an isomorphism. It must preserve Hermiticity, and no image may be the identity. Every pair of generators, under every relative translation, must commute or anticommute exactly as their images do. The local multiplicative relations (the $\mathbb{F}_2$ kernel on a window of translates) must coincide, with matching phases. A map that fails any check is rejected with the offending pair, e.g. `P_i ↦ σˣ_{d_i}` reports that `P_i` and `σˣ_{d_{i-1}}` commute while their images anticommute. A user-declared duality says nothing about the topological order, so `dual of … under K` always concludes by **Dual-Op**. Every term of the operand must match a generator up to translation.

### Example: $\mathbb{Z}_2$ Toric Code & Condensation Without Microscopic Boilerplate

In `examples/toric_gauge_combinators.weyl`, the entire $\mathbb{Z}_2$ Toric Code cylinder with rough and smooth boundary terms is synthesized in six lines—and proved algebraically identical to the hand-written star/plaquette Hamiltonian:

```weyl
model  ℤ₂ gauge theory with a boundary between its two condensates

given  Λ    : square lattice on a cylinder (circumference L, height W)
given  ∂Λ   : boundary of Λ at y = 0 with dangling edges d_i
given  ∂top : smooth termination of Λ at y = W
given  J    : positive integer
given  x, κ₁, κ₂ : small parameter

define bulk ≔ gauge ℤ₂ in (J · paramagnet on vertices(Λ)) with flux energy J
define R    ≔ boundary terms of bulk at ∂Λ condensing {1, e}
define S    ≔ boundary terms of bulk at ∂Λ condensing {1, m}

define H₀ ≔ bulk − R
define H  ≔ H₀ − x S − κ₁ Σ_i σᶻ_{d_i} − κ₂ Σ_i σᶻ_{h_i}

claim  H : Hermitian, local
claim  dual of (R + x S) under KW(∂Λ) = S + x R

define H_explicit ≔ − J Σ_v A_v − J Σ_p B_p − Σ_i P_i
                    − x Σ_i σˣ_{d_i} − κ₁ Σ_i σᶻ_{d_i} − κ₂ Σ_i σᶻ_{h_i}
claim  H = H_explicit

define 𝒟 ≔ condense {1, e₁e₂} in D(ℤ₂) ⊠ D(ℤ₂)
claim  𝒟 = D(ℤ₂)
```

Running `weylc explain examples/toric_gauge_combinators.weyl` prints the inferred physical types without expanding lattice sizes $L, W$:

```bash
$ weylc explain examples/toric_gauge_combinators.weyl
bulk : model on Λ, topological order D(ℤ₂), symmetry ℤ₂^(1), exact
R    : model on Λ, topological order D(ℤ₂), symmetry ℤ₂^(1), ∂Λ condenses {1, e}, exact
S    : model on Λ, topological order D(ℤ₂), symmetry ℤ₂^(1), ∂Λ condenses {1, m}, exact
𝒟    : topological order condense {1, e₁e₂} in D(ℤ₂) ⊠ D(ℤ₂) with anyons {1, e₂, m₁m₂, m₁f₂}
claim dual of (R + x S) under KW(∂Λ) = S + x R   [proved: exact bond-algebra identity]
claim H = H_explicit                             [proved: canonical normal form identical]
claim 𝒟 = D(ℤ₂)                                  [proved: modular (S, T) isomorphism]
```

::: info Trusted Computing Base (TCB) Invariant
High-level combinators never enlarge the trusted base. Every combinator lowers to core lattice terms (`weylc explain --expand`), and the type checker re-verifies the lowered terms from scratch. If the combinator-level type disagrees with the lowered microscopic type (e.g., braiding phase from $S$ vs. Pauli symplectic inner product), the compiler aborts with an internal error.
:::

## Anyon Condensation & Lagrangian Algebras

Anyon condensation transitions a parent UMTC $\mathcal{C}$ to a child phase $\mathcal{U} = \mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}$ by proliferating a **commutatively separable Frobenius algebra** (condensable algebra) $\mathcal{A} = \bigoplus_{a \in \mathcal{I}} n_a \, a$ with $n_a \in \mathbb{N}$ and $n_1 = 1$.

### Static Checks for Condensable & Lagrangian Algebras

When a user writes `condense 𝒜 in 𝒞` or declares a refinement type `LagAlg<𝒞>`, `weyl-topo` enforces four static conditions over $\mathbb{Q}(\zeta_n)$. First, the algebra must contain the vacuum with unit multiplicity ($n_1 = 1$), and every condensed simple anyon must have bosonic self-statistics:

$$n_a > 0 \implies \theta_a = 1.$$

Second, the quantum dimension $\dim(\mathcal{A}) = \sum_a n_a d_a$ must divide $\mathcal{D}$ for Abelian condensations, and equals $\mathcal{D}$ precisely when $\mathcal{A}$ is **Lagrangian** (yielding a trivial child phase $\mathcal{C}_{\mathcal{A}}^{\mathrm{loc}} \simeq \mathrm{Vec}$, i.e., a gapped boundary to vacuum):

$$\dim(\mathcal{A}) = \sum_{a \in \mathcal{I}} n_a d_a = \mathcal{D} \iff \mathcal{A} \text{ is Lagrangian}.$$

Finally, as a necessary condition for Lagrangian algebras, the multiplicity vector $n = (n_a)$ must be modular invariant:

$$S \, n = n, \qquad T \, n = n.$$

Because modular invariance alone is not sufficient for general non-Abelian MTCs, `weyl-topo` constructively enumerates valid Lagrangian algebras of $D(G)$ from subgroup-cocycle pairs $(K, \omega)$ with $K \le G$ up to conjugacy and $[\omega] \in H^2(K, U(1))$, rejecting any user-claimed vector $n$ outside the constructive enumeration with diagnostic `E0372`.

### Confinement, Identification, and Splitting

Under condensation of $\mathcal{A}$, anyons in $\mathcal{C}$ undergo confinement, identification, and splitting. Any anyon $b \in \mathcal{C}$ with non-trivial mutual braiding against a constituent $a \in \mathcal{A}$ ($M_{ab} \neq 1$, or more generally a non-local module structure) acquires a linear string tension and is confined in $\mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}$. Among the remaining deconfined anyons, two charges $b$ and $b'$ related by fusion with $\mathcal{A}$ become identical in the quotient phase ($b \sim b' \iff \exists a \in \mathcal{A},\; N_{ab}^{b'} > 0$). In non-Abelian theories, a deconfined anyon $b$ that can absorb $\mathcal{A}$ in multiple channels ($N_{ab}^b > 0$ for $a \neq 1$) additionally splits into distinct simple anyons in $\mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}$, conserving total quantum dimension $\dim(\mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}) = \mathcal{D} / \dim(\mathcal{A})$.

In the double-layer example `condense {1, e₁e₂} in D(ℤ₂) ⊠ D(ℤ₂)`, the composite charge $e_1 e_2$ has spin $\theta(e_1 e_2) = \theta(e_1)\theta(e_2) = 1 \cdot 1 = 1$, so $\mathcal{A} = 1 \oplus e_1 e_2$ is bosonic with $\dim(\mathcal{A}) = 2$ inside a parent phase of total quantum dimension $\mathcal{D}_{\mathrm{parent}} = 4$. Exactly eight anyons—$\{1, e_1, e_2, e_1 e_2, m_1 m_2, m_1 f_2, f_1 m_2, f_1 f_2\}$—braid trivially with $e_1 e_2$, whereas $m_1, m_2, f_1, f_2$ and their $e$-shifts are confined. Identifying $b \sim b \times e_1 e_2$ collapses the deconfined sector into four equivalence classes $\{[1], [e_2], [m_1 m_2], [m_1 f_2]\}$ with $\mathcal{D}_{\mathrm{child}} = 4 / 2 = 2$, recovering a child phase isomorphic to $D(\mathbb{Z}_2)$.

### Non-Abelian Example: $D(S_3)$ Condensation & Lagrangian Algebras

For $D(S_3)$ ($\mathcal{D} = 6$), `weyl-topo` enumerates the 4 subgroup conjugacy classes of $S_3$ (all with trivial $H^2(K, U(1))$), yielding 4 Lagrangian algebras and 2 non-Lagrangian condensable algebras:

```weyl
given  G : symmetric group S₃
given  𝒞 : topological order D(G)

-- Non-Lagrangian condensation: condense the 1D bosonic sign charge B (d_B = 1)
define 𝒰_B ≔ condense {1 ⊕ B} in 𝒞
claim  𝒰_B = D(ℤ₃)                     -- D(S₃) / {1, B} ≅ D(ℤ₃), 𝒟 = 6 / 2 = 3

-- All four Lagrangian algebras of D(S₃), each with dim(𝒜) = 6 = 𝒟
claim  1 ⊕ B ⊕ 2 C : Lagrangian algebra of 𝒞   -- K = {1}   (rough / pure electric)
claim  1 ⊕ C ⊕ D   : Lagrangian algebra of 𝒞   -- K = ℤ₂    (partial SSB)
claim  1 ⊕ B ⊕ 2 F : Lagrangian algebra of 𝒞   -- K = ℤ₃    (electric-magnetic mixed)
claim  1 ⊕ D ⊕ F   : Lagrangian algebra of 𝒞   -- K = S₃    (smooth / pure magnetic)
```

Notice the non-trivial multiplicity $n_C = 2$ in $\mathcal{A}_{\{1\}} = 1 \oplus B \oplus 2 C$: because $d_C = 2$, $\dim(\mathcal{A}_{\{1\}}) = 1 + 1 + 2 \times 2 = 6 = \mathcal{D}$. Under $\mathcal{A} = 1 \oplus B$, the 2-dimensional anyon $C$ ($B \times C = C$) splits into two Abelian anyons of $D(\mathbb{Z}_3)$, while the 3-dimensional flux anyons $D, E$ are confined.

## Fixed-Point Condensation & Braiding Cross-Checks

Weyl draws a strict semantic boundary between **geometric termination** and **dynamical condensation phase**. A declaration such as `given ∂Λ : boundary of Λ at y = 0 with dangling edges d_i` specifies only lattice geometry and truncated operators, whereas `claim ∂Λ condenses {1, e} at x = 0, κ₁ = 0, κ₂ = 0` is decided strictly at that solvable stabilizer fixed point via the quotient of the boundary stabilizer centralizer by endpoint string operators (`T-Bdy`). Away from the fixed point (`H = H₀ + V`), Weyl preserves the tag `at x = 0, κ₁ = 0, κ₂ = 0` rather than extrapolating fixed-point condensation to finite couplings $(x, \kappa_1, \kappa_2)$.

::: warning Static Diagnostics on Invalid Condensation & Braiding
Attempting to claim a wrong condensate or inconsistent anyon string braiding fails at compile time before any series expansion runs:

```bash
error[E0311]: the fixed-point condensation claim disagrees with the stabilizer quotient
  --> toric_boundary.weyl:23:8
   |  claim ∂top condenses {1, e} at x = 0, κ₁ = 0, κ₂ = 0
   |  the smooth termination has truncated stars and absorbs m
   = help: state the proven fixed-point subgroup {1, m}

error[E0360]: claimed algebra {1, f} is not a valid condensable algebra of D(ℤ₂)
  --> bad_condense.weyl:9:12
   |  anyons with n_a > 0 must be bosons (θ_a = 1), but θ(f) = −1
```
:::

For every pair of string operators annotated with anyon types (`e ↔ A_v = −1`, `m ↔ B_p = −1`) and intersection number $k$, rule `T-Braid` checks that the categorical prediction $\epsilon_{\mathrm{cat}} = M(\alpha, \beta)^k$ matches the microscopic Pauli symplectic inner product $\epsilon_{\mathrm{symp}} = (-1)^{\omega(g_a, g_b)}$. Any discrepancy triggers `E0340`, providing a zero-cost cross-check between the categorical type layer and the microscopic operator kernel.

## Internal Representation & Static Check Complexity

Inside `weyl-topo` and `weyl-types`, topological orders and refinement predicates are stored as immutable interned structures whose verification cost is independent of the symbolic lattice dimensions $(L, W)$:

```rust
pub struct PreMetricGroup {
    pub order: usize,                 // |A| = |G|^2 for Abelian D(G)
    pub spins: Vec<Cyclotomic>,       // theta(a) in Q(zeta_n)
    pub braiding: Vec<Cyclotomic>,    // M(a, b) = theta(a + b) / (theta(a) * theta(b))
}

pub struct LagAlg {
    pub parent: TopoId,
    pub multiplicities: Vec<u32>,     // n_a in N with n_1 = 1, sum n_a d_a = D
    pub witness: Option<(SubgroupId, Cocycle2Id)>, // constructive (K, omega) witness
}
```

| Static Check | Algorithm in `weyl-topo` | Complexity | Lattice-Size Dependent? |
| --- | --- | --- | --- |
| Abelian Lagrangian check (`Lagrangian<T>`) | Verify $\|L\|^2 = \|A\|$ and $\theta\|_L = 1$ | $O(\|L\|)$ | No |
| Non-Abelian `LagAlg<T>` enumeration | Enumerate $(K, \omega)$ up to conjugacy + $H^2(K, U(1))$ | $O(\|\mathrm{Sub}(G)\| \cdot \|H^2\|)$ | No |
| 3-cocycle verification ($\delta \omega = 1$) | Bounded exhaustive table check over $G^4$ | $O(\|G\|^4)$ | No |
| Fixed-point condensation (`T-Bdy`) | Boundary stabilizer centralizer quotient on representative cells | $O(C \cdot K \cdot R^d)$ | No |
| Braiding cross-check (`T-Braid`) | Compare $M(\alpha, \beta)^k$ against $(-1)^{\omega(g_a, g_b)}$ | $O(R^d)$ | No |

