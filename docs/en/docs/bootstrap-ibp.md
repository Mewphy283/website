---
title: Quantum Bootstrap & IBP Reduction
description: Quantum-mechanical and matrix-model bootstrap as exact affine SDPs solved numerically, and Feynman-integral IBP reduction (Laporta systems, exact sparse elimination, pivot-plan search) at a recorded rational kinematic point.
group: High Energy & Field Theory
subgroup: Bootstrap & Amplitudes
order: 10
status: draft
---

Quantum bootstrap and integration-by-parts (IBP) reduction both turn physics into linear algebra over exact rationals. A bootstrap bound is an affine semidefinite program whose matrices are exact, but whose optimum is found numerically. An IBP reduction is an exact sparse linear system whose solution expresses every integral through a few master integrals. `weylc` keeps that difference in the error tag: an SDP solution is never `Exact`, an IBP reduction is.

## Quantum Bootstrap

### Moment-Matrix Positivity

For a Hermitian $H$, a state $|\psi\rangle$ and operators $\mathcal{O}_1, \dots, \mathcal{O}_K$, the moment matrix is positive semidefinite:

$$\mathcal{M}_{ij} = \langle \psi | \mathcal{O}_i^\dagger \mathcal{O}_j | \psi \rangle \succeq 0.$$

An eigenstate with $H|\psi\rangle = E|\psi\rangle$ also satisfies

$$\langle [H, \mathcal{O}] \rangle = 0, \qquad \langle H \mathcal{O} \rangle = E \langle \mathcal{O} \rangle.$$

For the anharmonic oscillator $H = p^2 + x^2 + g x^4$ with $[x, p] = i$, the choice $\mathcal{O} = x^s p$ gives the recursion

$$4 t E \langle x^{t-1} \rangle + t(t-1)(t-2) \langle x^{t-3} \rangle - 4(t+1) \langle x^{t+1} \rangle - 4 g (t+2) \langle x^{t+3} \rangle = 0,$$

so with parity and $\langle 1 \rangle = 1$ every even moment is a polynomial in $(E, \langle x^2 \rangle)$. For a large-$N$ Hermitian matrix model with potential $W(M)$, single-trace moments obey the loop equations

$$\left\langle \operatorname{Tr}\!\left(W'(M) M^n\right) \right\rangle = \sum_{k=0}^{n-1} \left\langle \operatorname{Tr} M^k \right\rangle \left\langle \operatorname{Tr} M^{n-1-k} \right\rangle \qquad (N \to \infty).$$

Fixing all but finitely many unknowns makes $\mathcal{M} \succeq 0$ an SDP in those unknowns.

### In Weyl

The surface language has the carrier for this set of states: `moment_cone of H in sector S` has type `Ty::States`, records that its states are stationary under `H` in sector `S`, and is rejected unless `H` is Hermitian and `S` is a declared sector.

```weyl
define K ≔ moment_cone of H in sector S
```

<Badge type="warning" text="Draft" /> Generating the moment matrix from such a declaration is not implemented. The SDP is written as an `SdpProblem` in JSON: named `variables`, a `sense` (`minimize` or `maximize`), an affine `objective`, and `blocks`, each a `dimension` and the upper-triangle `entries` whose values are affine expressions with exact rational coefficients. `weylc sdp` exports it as a numerical kernel and optionally solves it, with Clarabel or CSDP ([SDP solving](./interop-ecosystem#sdp-solving-weylc-sdp)). Every number in the solution is a floating-point estimate that carries the problem's error tag; a value taken from it into a program is declared with an external source such as `Epi{sdpb}`.

## IBP Reduction

### Identities and Master Integrals

An $L$-loop family with denominators $D_1, \dots, D_m$ is indexed by integer powers $\mathbf{a}$:

$$I(a_1, \dots, a_m) = \int \prod_{j=1}^L d^d k_j \, \frac{1}{D_1^{a_1} \cdots D_m^{a_m}}.$$

Total derivatives integrate to zero in dimensional regularization, so every loop momentum $k_i$ and every momentum $v$ give

$$\int \prod_{j=1}^L d^d k_j \, \frac{\partial}{\partial k_i^\mu} \left( \frac{v^\mu}{D_1^{a_1} \cdots D_m^{a_m}} \right) = 0,$$

a linear relation among integrals with shifted powers. Laporta's algorithm writes these relations for many seeds $\mathbf{a}$ and eliminates, so that every integral becomes a combination of finitely many master integrals:

$$I(\mathbf{a}) = \sum_{\alpha} c_\alpha \, I_\alpha.$$

### `weylc ibp`

`weyl-tir` works at one rational point: $d$ and every kinematic invariant are rationals recorded in the input, and so are the coefficients $c_\alpha$. The input is either explicit relations (`integrals` and sparse `relations`) or an `IbpFamily`, from which `weylc` generates the Laporta system:

| Field | Meaning |
| --- | --- |
| `point` | $d$ and any other recorded values |
| `loops`, `externals` | Momentum names; externals are linearly independent |
| `kinematics` | $(p, q, p \cdot q)$ for every pair of externals, squares included |
| `propagators` | $D = q^2 + \text{mass\_term}$, $q$ an integer combination of momenta; one per scalar product with a loop momentum, so those outside the sector act as irreducible numerators |
| `sectors` | Top sectors; seeds come from these and all their subsectors |
| `max_dots`, `max_numerators` | Extra denominator powers and total numerator power of the seeds |

Integrals of scaleless sectors, found by Lee's criterion on the Symanzik polynomials, vanish and are dropped. The generated integrals are ordered most complex first, so the default elimination keeps the simplest ones as masters.

Supply an explicit `pivot_order` or leave it empty and set `pivot_weights`. The score adds `incidence` times the summed lengths of rows containing the integral and subtracts `complexity` times the sum of absolute exponents. Lower scores come first.

With the `mlir` feature, search for weights offline on `laporta10.json` and apply the selected plan with `ibp`. `evolve` writes the plan to the named file and prints timings and candidate comparisons.

```sh
weylc evolve examples/laporta10.json -o laporta.plan.json
weylc ibp examples/laporta10.json --plan laporta.plan.json -o reduction.json
```

Elimination (`weyl_num::linear`) is exact over $\mathbb{Q}$. A pivot plan fixes the column priority, whether pivots minimize fill-in (`minimum_fill`), and limits on arithmetic operations, nonzeros and coefficient bits. The result is the list of masters, elimination statistics, and a `TirKernel::AffineMap` from master values to every integral, tagged `Exact`:

```console
$ weylc ibp examples/tadpole_ibp.json -o reduction.json --kernels kernels.json \
    --search examples/tadpole_ibp_search.json
reduced 4 integrals to 1 masters: I1
```

`--plan` gives one plan; `--search` measures up to 32 plans under a total operation budget and keeps the best by `operations`, `fill` or `coefficient_bits`. The chosen plan is written next to the output as `reduction.json.plan.json`. The kernel file goes to `weylc compile --tir-json` like any other ([MLIR lowering](./mlir)).

<Badge type="warning" text="Draft" /> Coefficients as rational functions of $d$ and the invariants (by sampling many points and reconstructing) are not implemented; neither are syzygy-based seeds.

### Scheduling

A `weylc mcp` session opened on an IBP input offers `ibp.reduce` and `ibp.optimize`, optionally followed by `aot.optimize` ([LLM pass](./llm-pass)). The scheduler chooses pivot orders and limits; the relations, the point and the reduced coefficients are not reachable through any tool.
