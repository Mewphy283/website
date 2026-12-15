---
title: Symbolic Middle-End & MLIR Lowering
description: How Weyl separates its pure-Rust symbolic middle-end (SIR and KIR) from numerical lowering, where TIR kernels become standard-dialect MLIR that is checked by a reference interpreter and compiled ahead of time with an LLVM toolchain.
group: Compilers & AI Scheduling
subgroup: IR & MLIR
order: 19
---

Weyl draws a hard boundary between its **symbolic middle-end (SIR + KIR)** and its **numerical back-end (TIR → MLIR / Cranelift)**. Graded non-commutative normal forms, monomial-ideal truncation and tens of millions of sparse operator terms stay in pure-Rust symbolic kernels. Only after every symbolic parameter is eliminated and every rational coefficient is reconstructed (CRT + Wang) does a result become a `TirKernel` and enter `weyl-mlir`.

::: info Why MLIR stays out of the symbolic middle-end
SSA graphs suit dense tensors and structured control flow. High-order perturbation theory is dominated by streams of $10^7\text{–}10^8$ sparse non-commutative words, multi-prime $\mathbb{F}_p$ accumulation and external-memory sorting, for which per-node allocation and pointer chasing are the wrong representation.
:::

## Symbolic Middle-End: SIR Templates & KIR Flat Streams

### 1. SIR: Translation-Orbit Templates & `DeriveGraph`

SIR keeps Hamiltonians unexpanded as translation-orbit `TermTemplate`s and encodes `expand`, `estimate` and `compare` steps as a dataflow DAG (`DeriveGraph`). Equality saturation with `egg` and the Pass Manager (including sandboxed LLM scheduling) act only on SIR:

```rust
pub struct TermTemplate {
    pub name: SmolStr,
    pub coeff: ParamPoly,       // rational polynomial in J, x, κ₁, κ₂
    pub local: LocalOp,         // unit-cell pattern: (offset, sublattice, generator)
    pub orbit: OrbitSpec,       // translation group and domain (bulk / Bot / Top)
    pub tags: TermTags,         // conserved charge, Hermiticity, unperturbed flag, T_n grade
}

pub struct DeriveGraph {
    pub nodes: Arena<PassNode>,
    pub edges: Vec<(NodeId, NodeId, ValueKind)>,
}

pub struct PassNode {
    pub pass: SmolStr,
    pub label: SmolStr,
    pub params: serde_json::Value,
    pub out_err: Err,           // statically inferred error tag
    pub state: NodeState,
}
```

### 2. KIR: Sparse Non-Commutative Term Streams

Once a pass fixes clusters, sectors and orders, SIR instantiates into KIR: a flat, 8-byte-aligned stream of records sorted by canonical monomial, modeled on FORM's external-memory merge:

```rust
#[repr(C, align(8))]
pub struct TermHeader {
    pub len: u32,       // record size in bytes, padded to 8
    pub mono_len: u16,  // byte length of the canonical monomial
    pub flags: u16,     // bit 0: parity of i; the sign is folded into the coefficient
}
// [TermHeader][coeff: [u64; K]][mono: mono_len bytes][pad to 8]
```

Coefficients accumulate in Montgomery form across $K$ 63-bit prime fields. Near the memory budget, the streaming operators (`Multiply`, `Normalize`, `Project`, `Truncate`, `Apply`) run MSD radix sort, spill chunks to disk and merge them with a loser tree; `Reconstruct` performs CRT lifting and Wang rational reconstruction ([Symbolic CAS](./symbolic-cas)).

## The Symbolic–Numerical Boundary: `TirKernel`

```rust
pub enum TirKernel {
    Tensor(TensorProgram),          // staged row-major contractions (one-site DMRG actions, …)
    AffineMap(AffineMap),           // sparse affine map with named coordinates (IBP reductions, SDP blocks)
    MatVec { basis: SectorBasis, terms: Vec<PauliTerm>, precision: Precision },
    SeriesTable { var: String, coeffs: Vec<Rational>, err: Err },
    MultiSeriesTable { vars: Vec<String>, terms: Vec<(Vec<u32>, Rational)>, err: Err },
    OperatorSeries { operator: FermionOperator, vars: Vec<String>, terms: Vec<(Vec<u32>, Rational)>, err: Err },
}
```

`MatVec` is real or complex and runs in `f64` or double-double (`Precision::DoubleDouble`, about 106 significand bits). Buffers are planar: `[v]`, `[re, im]`, `[hi, lo]` or `[re_hi, re_lo, im_hi, im_lo]`. `OperatorSeries` is one scalar coefficient of a Schrieffer–Wolff correction together with the exact normal-ordered fermion operator it multiplies.

## `weyl-mlir`

`weyl-mlir` lowers `TirKernel`s to MLIR in the **generic operation syntax**, using only the `builtin`, `func`, `arith`, `math`, `memref` and `scf` dialects. There is no custom dialect, so every module it prints is accepted by a stock `mlir-opt`.

| Module | Role | Needs LLVM? |
| --- | --- | --- |
| `ir.rs`, `parse.rs` | Data model, printer and parser of the generic syntax | no |
| `verify.rs` | Structural verifier: SSA dominance, operand and result types, region shapes | no |
| `interp.rs` | Reference interpreter over `f64`/`i64` buffers | no |
| `lower.rs`, `tensor.rs` | `TirKernel` → `Module` | no |
| `aot.rs`, `artifact.rs` | `mlir-opt` → `mlir-translate` → `clang` as external processes; native artifacts with C entry points | yes |
| `inprocess.rs` (feature `melior`) | The same passes through the MLIR C API, LLVM code generation to an object file, and a JIT | linked |

### Lowering rules

| Kernel | Emitted function | How |
| --- | --- | --- |
| `MatVec` | `@name(in…, out…: memref<?xf64>)`, one memref per plane | A Pauli term sends a basis state to `ket ^ xmask` with weight `±c`, the sign being the parity of `ket` under the term's `Z`/`Y` mask. The image row of every column is tabulated once per distinct `xmask` (or recomputed, as the plan chooses), so sector bases need no hash lookup. Double-double planes use `TwoSum` and FMA `TwoProd`. |
| `SeriesTable` | `@name(x: f64) -> f64` | Horner's rule over a constant table |
| `MultiSeriesTable`, `OperatorSeries` | `@name(xs: memref<?xf64>) -> f64` | Term by term, monomials by repeated multiplication |
| `AffineMap` | `@name(in, out: memref<?xf64>)` | CSR rows over constant column and coefficient tables |
| `Tensor` | `@name(in, out, scratch: memref<?xf64>)` | The planned contraction steps in order. Each step follows its register tiling as loops, with the lane axis innermost. Intermediates lie back to back in the caller's `scratch` of `TensorProgram::scratch_len` elements; nothing is allocated inside the call |

Floating-point operations are emitted in the order of the `weyl-tir` reference evaluators, and every `f64` constant is printed as its IEEE 754 bit pattern, so results agree **bit for bit**. A sector basis is limited to 63 qubits. The error tag stays on the `TirKernel` and in the artifact metadata, not in the MLIR text: compiled code is a numerical backend and never produces an `Exact` value.

## Inspecting Lowered IR

```bash
$ weylc dump-ir --emit mlir --order 6 examples/toric_boundary.weyl      # all kernels, kernel_0, kernel_1, …
$ weylc dump-ir --emit llvm-ir --order 6 examples/toric_boundary.weyl   # through mlir-opt and mlir-translate
$ cargo run -p weyl-mlir --example emit                                 # a series table and a two-qubit H·v
```

Tables are private globals named `__weyl_tbl_<len>_<function>_<table>`. The series $-1 - \tfrac14 x^2$ lowers to:

```mlir
"builtin.module"() ({
  "memref.global"() {constant, initial_value = dense<[0xBFF0000000000000, 0x0000000000000000, 0xBFD0000000000000]> : tensor<3xf64>, sym_name = "__weyl_tbl_2_e0_coeff", sym_visibility = "private", type = memref<3xf64>} : () -> ()
  "func.func"() ({
  ^bb0(%0: f64):
    %1 = "memref.alloca"() {operandSegmentSizes = array<i32: 0, 0>} : () -> memref<1xf64>
    %2 = "arith.constant"() {value = 0 : index} : () -> index
    %3 = "arith.constant"() {value = 0x0000000000000000 : f64} : () -> f64
    "memref.store"(%3, %1, %2) : (f64, memref<1xf64>, index) -> ()
    %4 = "memref.get_global"() {name = @__weyl_tbl_2_e0_coeff} : () -> memref<3xf64>
    %5 = "arith.constant"() {value = 2 : index} : () -> index
    %6 = "arith.constant"() {value = 0 : index} : () -> index
    %7 = "arith.constant"() {value = 3 : index} : () -> index
    %8 = "arith.constant"() {value = 1 : index} : () -> index
    "scf.for"(%6, %7, %8) ({
    ^bb0(%9: index):
      %10 = "arith.subi"(%5, %9) : (index, index) -> index
      %11 = "memref.load"(%4, %10) : (memref<3xf64>, index) -> f64
      %12 = "memref.load"(%1, %2) : (memref<1xf64>, index) -> f64
      %13 = "arith.mulf"(%12, %0) : (f64, f64) -> f64
      %14 = "arith.addf"(%13, %11) : (f64, f64) -> f64
      "memref.store"(%14, %1, %2) : (f64, memref<1xf64>, index) -> ()
      "scf.yield"() : () -> ()
    }) : (index, index, index) -> ()
    %15 = "memref.load"(%1, %2) : (memref<1xf64>, index) -> f64
    "func.return"(%15) : (f64) -> ()
  }) {function_type = (f64) -> (f64), sym_name = "e0"} : () -> ()
}) : () -> ()
```

## Ahead-of-Time Compilation (`weylc compile`)

Build with the `mlir` feature to use the LLVM backend of `weylc compile`. It needs `mlir-opt`, `mlir-translate` and `clang` from one LLVM installation (found in `/usr/lib/llvm-N/bin`, newest first, then `PATH`, or given with `--toolchain DIR`):

```console
$ weylc compile examples/hubbard_dimer_sw.weyl --order 4 -o hubbard.so
$ weylc compile --tir-json kernels.json -o kernels.so --kernel 0,2 -O 3
```

When compiling Weyl source, `--order N` follows the same rule as `weylc run`. Supply a positive integer. Each expansion stops at the smaller of its declared order and `N`, so the first command computes through at most fourth order. `--tir-json` reads generated kernels directly and skips expansion.

The output is a shared library (or, with `--object`, a relocatable object), plus `hubbard.so.h` and `hubbard.so.json`. Every exported kernel has one checked entry point:

```c
int weyl_kernel_0(const double *input, size_t input_len, double *output, size_t output_len);
/* 0 on success, -1 for a null buffer, -3 for a wrong length */
```

The JSON records dimensions, variable order, buffer layout, source coefficients and error tags. For `OperatorSeries`, it also records each coefficient's fermion modes and exact operator, so the correction to $H_0$ can be rebuilt at any parameter point. `--tir-json` accepts the kernel arrays of `weylc dump-ir --emit tir-json`, `weylc mpo`, `weylc sdp` and `weylc ibp`. Python loads the artifact with `weyl.NativeKernels.load("hubbard.so", "hubbard.so.json")` ([Interop](./interop-ecosystem#weyl-ffi)).

The lowering passes are fixed:

```text
--convert-scf-to-cf --expand-strided-metadata --finalize-memref-to-llvm
--convert-math-to-llvm --convert-arith-to-llvm --convert-func-to-llvm
--convert-cf-to-llvm --reconcile-unrealized-casts
```

`clang` runs with `-ffp-contract=off` and without fast-math, so compiled kernels keep the reference evaluation order.

### Compiler plan search

`--search search.json` measures candidate plans on supplied workloads and keeps the best one. Its compiler options are written to `<output>.plan.json`, and `--plan` reapplies them later without a new search. A plan chooses the following:

- `-O0` to `-O3`;
- the MatVec loop order (`terms_first` or `rows_first`) and permutation storage (`table` or `compute`);
- loop handling (`automatic`, `scalar`, `unroll`);
- an ordered list of semantics-preserving MLIR passes (`canonicalize`, `cse`, `loop_invariant_code_motion`, `mem2reg`).

The objective is `execution_time`, `compilation_time`, `artifact_size` or `kernel_memory`. Every candidate must match the reference evaluator bit for bit on the workloads. On Linux the search runs in a supervised worker whose process group is killed when its CPU, wall-time, memory or disk budget runs out. The best fully measured candidate is kept. In an MCP session, the same search is an `aot.optimize` step at the end of a `schedule.submit` plan, and replay applies the recorded plan without timing it again.

### In-process pipeline (`melior`)

With the `melior` feature, `weyl_mlir::inprocess` runs the same pass pipeline through the MLIR C API, generates an object file with LLVM, and offers a JIT that runs lowered kernels without spawning the three tools. Shared libraries still come from the external toolchain, because they need a linker. Both paths take the printed module, and the tests check that their results agree bit for bit.

::: tip No LLVM is needed to build or test Weyl
Everything outside `aot.rs`, `artifact.rs` and `inprocess.rs` is pure Rust, and tests that need a toolchain skip themselves without one. Interactive runs and the ED hot loops use the Cranelift JIT ([`weyl-jit-clif`](./llvm-cranelift)).
:::

## How the Backend Is Checked

- **Round trip.** Parsing a printed module gives an equal module, and printing it again gives identical text.
- **Structure.** `verify` accepts every emitted module and rejects one with an injected type error, so an unverified module never reaches external tools.
- **Differential execution.** The interpreter matches the `weyl-tir` evaluators bit for bit, for MatVec on full and sector bases (real, complex, double-double), series, affine maps and tensor programs.
- **Native execution.** With a toolchain installed, compiled artifacts are called through their C entry points and compared bit for bit with the reference. This includes the complex double-double MatVec.
