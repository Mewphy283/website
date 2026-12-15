---
title: Cranelift JIT, GPU Compute & LLVM AOT
description: How Weyl turns numerical kernels into machine code with a pure-Rust Cranelift JIT, which oracle and runtime loops run on the GPU through wgpu, and when to use LLVM AOT instead.
group: Compilers & AI Scheduling
subgroup: Codegen & FFI
order: 20
---

For CPU execution, use Cranelift for JIT compilation or [MLIR](./mlir) and LLVM for shared libraries. On GPUs, Weyl uses `wgpu` for Krylov iterations and batch operations. TileLang can also compile specialized tensor contractions.

| | Cranelift JIT | GPU (`wgpu`) | LLVM AOT |
| --- | --- | --- | --- |
| Native dependencies | none | a Vulkan, Metal or DX12 adapter; CPU fallback | `mlir-opt`, `mlir-translate`, `clang` |
| Kernels | every `TirKernel` kind | fixed WGSL shaders | every `TirKernel` kind |
| Used for | ED controls, in-process evaluation | momentum-block Lanczos, statevector simulation, batched searches | exported artifacts, tuned plans |

## Cranelift JIT (`weyl-jit-clif`)

`weyl-jit-clif` compiles every numerical kernel to native code:

- `MatVec` on a full or sector-reduced basis of up to 64 qubits, real or complex, in `f64` or double-double;
- `Tensor` contraction programs and `AffineMap`s;
- `SeriesTable`, `MultiSeriesTable` and `OperatorSeries` evaluators.

Row $b$ of a Pauli `MatVec` is

$$\text{out}[b] = \sum_{t} c_t \, s_t(k_t) \, \text{in}[k_t], \qquad k_t = b \oplus f_t,$$

where $f_t$ is the flip mask of word $t$ (its $X$ and $Y$ sites), and $s_t(k)$ is its phase on ket $k$: the word's own phase, a factor $i$ per $Y$, and a sign for each $Y$ or $Z$ site set in $k$. The generated loop holds every mask and coefficient as an immediate, so each term in each plane costs one load, one population count and one multiply-add. A sector basis also passes its state and permutation tables.

```rust
pub struct CompiledMatVec {
    basis_dim: usize,
    precision: Precision,       // F64 or DoubleDouble
    complex: bool,
    n_terms: usize,             // words with a nonzero coefficient
    states: Vec<i64>,           // sector tables; empty for the full basis
    perm: Vec<i64>,
    entry: MatVecEntry,         // fn(planes, states, perm, start_row, end_row)
    _code: Code,
}
```

Buffers are planar, in the same layout the MLIR backend uses: `[v]`, `[re, im]`, `[hi, lo]` or `[re_hi, re_lo, im_hi, im_lo]`. Double-double planes use Knuth's `TwoSum`, Dekker's `QuickTwoSum` and FMA `TwoProd`, emitted into Cranelift IR to match `weyl_num::dd::Dd` operation for operation:

```rust
#[repr(C)]
pub struct Dd { pub hi: f64, pub lo: f64 }   // same layout as C's struct { double hi, lo; }
```

### Tensor contractions

`TensorProgram::plan` orders the pairwise contractions of up to six inputs. It tries every order, keeps in each intermediate only the axes still needed later, and chooses intermediate layouts by coordinate descent over axis permutations. Each step gets a register tiling of rows by lanes, with lanes paired into `F64X2` vectors; an operand constant along the lane axis is broadcast, and one without the row axis is shared by all rows. A machine model charges loads, arithmetic, loop overhead and the add latency of each reduction iteration; the planner minimizes this cost, then scratch space. The JIT emits each tiling with strength-reduced pointers, unrolls short reductions and merges adjacent loops that every tensor traverses as one strided run.

The one-site DMRG action $y_{lsr} = \sum L_{lwk} W_{wstv} R_{rvq} x_{ktq}$ runs at about 20–28 GFLOP/s across bond dimensions 4–128. `cargo test -p weyl-jit-clif --lib --release mpo_contraction_performance -- --ignored --nocapture` times it.

### Determinism and threads

Terms are added in kernel order with plain IEEE operations, with no reassociation and no fusion across terms. A real `f64` kernel therefore returns exactly what `TirKernel::apply_matvec_f64` returns. The tensor, affine and series kernels perform their reference evaluators' operations in the same order.

`CompiledMatVec` is `Send + Sync`: the code reads its input, writes disjoint output rows, and touches no other state. Bases below $2^{17}$ states run on the calling thread. Larger ones are split into ranges of at least `ROWS_PER_TASK = 1 << 14` rows across `std::thread::scope` workers. Each row sums its terms in fixed order, so the result does not depend on the thread count. Differential tests compare `to_bits()` against the reference on random kernels.

### Where it is used

The ED oracle diagonalizes a Hamiltonian reduced by its own stabilizer algebra. Before a verdict from that reduction is trusted, `weylc` computes the same sector energies once without it: the microscopic Hamiltonian becomes a full-basis `MatVec`, is compiled by the JIT, and is diagonalized by a Lanczos iteration projected with the microscopic symmetry operators. On the full basis this is limited to $N \le 24$ qubits. The `jit` feature is on by default. Without it, `weylc` runs no unreduced control and says so.

## GPU Compute (`wgpu`)

`weyl_num::device` picks one non-CPU adapter per process, probes `SHADER_F64`, and raises buffer limits to what the adapter allows. Without a suitable adapter, every caller takes its CPU path. Setting `WEYL_GPU_DIAGNOSTICS` prints the selection. Shaders are WGSL, and double-double arithmetic is emulated in `f64` pairs.

| Crate | GPU work |
| --- | --- |
| `weyl-oracle` | Momentum-block Lanczos with Krylov vectors resident on the device, split into pages of the storage-binding limit; the Schrieffer–Wolff footprint check |
| `weyl-ffi` | Statevector gate application, measurement and Taylor time steps for [`weylc quantum`](./interop-ecosystem#quantum-circuits-weylc-quantum) |
| `weyl-egraph` | Batched extraction of Pauli-word alternatives |
| `weyl-neural-rt` | Descriptor, equivariant-network and graph-network evaluation for the [neural runtime](./llm-pass) |

## MPO and PEPS contractions

`weylc mpo` exports a one-site DMRG MPO application. `weylc peps` contracts an open 2×2 PEPS with physical indices ordered northwest, northeast, southwest, southeast. Save the horizontal and vertical bond dimensions and the physical dimension in `plaquette.json`.

```json
{"horizontal": 4, "vertical": 4, "physical": 2}
```

With the `jit` feature, calibrate the host and pass its profile to the contraction planner. `peps` writes the chosen steps to a TIR kernel array.

```sh
weylc calibrate --backend clif -o machine.json
weylc peps plaquette.json --machine machine.json -o peps.json
```

For GPU compilation, build with `cargo build -p weylc --features tilelang`. Provide the target GPU, its driver and a Python environment with TileLang installed. Set `WEYL_TILELANG_PYTHON` to override `python3`. This command compiles the tensor above to CUDA PTX. For ROCm use `--target rocm -o peps.hsaco`.

```sh
weylc compile --backend tilelang --target cuda --tir-json peps.json -o peps.ptx
```

For an array of several kernels, select one tensor with a zero-based `--kernel N`. You can also pass `--target cuda` or `--target rocm` directly to `mpo` or `peps` to write both JSON and device code.

## LLVM AOT

When a kernel must run outside Weyl, or a long run justifies a few seconds of compilation and a measured plan, `weylc compile` lowers it through MLIR and LLVM into a shared library with a C header and JSON metadata. Compiler plans can be searched on real workloads. Both are described in [MLIR lowering](./mlir#ahead-of-time-compilation-weylc-compile). The C ABI, the Python module and inbound libraries (Eigen, LAPACK, ARPACK, ITensor, HDF5) are in [`weyl-ffi`](./interop-ecosystem#weyl-ffi).
