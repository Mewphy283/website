---
title: Cranelift JIT、GPU 计算与 LLVM AOT
description: Weyl 如何用纯 Rust 的 Cranelift JIT 把数值内核编译为机器码，哪些 oracle 与运行时循环经 wgpu 在 GPU 上运行，以及何时改用 LLVM AOT。
group: 编译器与 AI 调度
subgroup: 代码生成
order: 20
---

CPU 上的数值内核可由 Cranelift 即时编译，或经 [MLIR](./mlir) 和 LLVM 编译成共享库。GPU 上，Weyl 通过 `wgpu` 运行 Krylov 迭代和批处理，也能用 TileLang 为张量收缩生成专用内核。

| | Cranelift JIT | GPU（`wgpu`） | LLVM AOT |
| --- | --- | --- | --- |
| 原生依赖 | 无 | Vulkan、Metal 或 DX12 适配器；无则回退到 CPU | `mlir-opt`、`mlir-translate`、`clang` |
| 内核 | 全部 `TirKernel` 种类 | 固定的 WGSL 着色器 | 全部 `TirKernel` 种类 |
| 用途 | ED 对照、进程内求值 | 动量块 Lanczos、态矢量模拟、批量搜索 | 导出制品、调优计划 |

## Cranelift JIT（`weyl-jit-clif`）

`weyl-jit-clif` 把每种数值内核编译为原生代码：

- 全基或扇区约化基上至多 64 个量子比特的 `MatVec`，实或复，`f64` 或 double-double；
- `Tensor` 收缩程序与 `AffineMap`；
- `SeriesTable`、`MultiSeriesTable` 与 `OperatorSeries` 求值器。

Pauli `MatVec` 的第 $b$ 行为

$$\text{out}[b] = \sum_{t} c_t \, s_t(k_t) \, \text{in}[k_t], \qquad k_t = b \oplus f_t,$$

其中 $f_t$ 是第 $t$ 个字的翻转掩码（其 $X$ 与 $Y$ 格点），$s_t(k)$ 是它在 ket $k$ 上的相位：字自身的相位、每个 $Y$ 一个因子 $i$，以及 $k$ 中每个置位的 $Y$ 或 $Z$ 格点一个符号。生成的循环把每个掩码和系数都作为立即数，每项每个平面只需一次加载、一次 popcount 和一次乘加。扇区基另外传入其状态表与置换表。

```rust
pub struct CompiledMatVec {
    basis_dim: usize,
    precision: Precision,       // F64 或 DoubleDouble
    complex: bool,
    n_terms: usize,             // 系数非零的字数
    states: Vec<i64>,           // 扇区表；全基时为空
    perm: Vec<i64>,
    entry: MatVecEntry,         // fn(planes, states, perm, start_row, end_row)
    _code: Code,
}
```

缓冲区按平面排布，与 MLIR 后端相同：`[v]`、`[re, im]`、`[hi, lo]` 或 `[re_hi, re_lo, im_hi, im_lo]`。double-double 平面用 Knuth 的 `TwoSum`、Dekker 的 `QuickTwoSum` 与 FMA `TwoProd`，直接写入 Cranelift IR，与 `weyl_num::dd::Dd` 逐运算一致：

```rust
#[repr(C)]
pub struct Dd { pub hi: f64, pub lo: f64 }   // 与 C 的 struct { double hi, lo; } 布局相同
```

### 张量收缩

`TensorProgram::plan` 为至多六个输入安排两两收缩的顺序：遍历所有顺序，每个中间张量只保留之后仍需要的轴，并在轴排列上做坐标下降选择中间布局。每一步得到一个“行 × lane”的寄存器分块，lane 两两组成 `F64X2` 向量；沿 lane 轴不变的操作数被广播，不含行轴的操作数被所有行共享。机器模型计入载入、算术、循环开销以及每次归约迭代的加法延迟；规划器先最小化该成本，再最小化暂存空间。JIT 用强度削减后的指针生成每个分块，展开短归约，并把每个张量都按同一跨步连续遍历的相邻循环合并为一层。

单点 DMRG 作用 $y_{lsr} = \sum L_{lwk} W_{wstv} R_{rvq} x_{ktq}$ 在键维 4–128 上约为 20–28 GFLOP/s。用 `cargo test -p weyl-jit-clif --lib --release mpo_contraction_performance -- --ignored --nocapture` 计时。

### 确定性与线程

各项按内核顺序以普通 IEEE 运算相加，不重结合、不跨项融合，因此实 `f64` 内核的结果与 `TirKernel::apply_matvec_f64` 完全相同；张量、仿射与级数内核也按参考求值器的顺序执行运算。

`CompiledMatVec` 是 `Send + Sync`：代码只读输入、写互不相交的输出行，不触及其他状态。基维数低于 $2^{17}$ 时在调用线程上运行；更大时按每段至少 `ROWS_PER_TASK = 1 << 14` 行分给 `std::thread::scope` 工作线程。每行按固定顺序求和，结果与线程数无关。差分测试在随机内核上与参考实现比较 `to_bits()`。

### 用在何处

ED oracle 对角化的是经自身稳定子代数约化后的哈密顿量。在信任这一约化的结论之前，`weylc` 不经约化把同样的扇区能量再算一次：微观哈密顿量成为全基 `MatVec`，由 JIT 编译，再用微观对称算符投影的 Lanczos 迭代对角化。全基限制了规模（$N \le 24$ 个量子比特）。`jit` 特性默认开启；关闭时 `weylc` 不做未约化对照，并给出说明。

## GPU 计算（`wgpu`）

`weyl_num::device` 为每个进程选定一个非 CPU 适配器，探测 `SHADER_F64`，并把缓冲区上限提到适配器允许的值；没有合适的适配器时，各调用方走 CPU 路径。设置 `WEYL_GPU_DIAGNOSTICS` 会打印选择过程。着色器用 WGSL 编写，double-double 以 `f64` 对模拟。

| crate | GPU 上的工作 |
| --- | --- |
| `weyl-oracle` | 动量块 Lanczos，Krylov 向量常驻设备并按存储绑定上限分页；Schrieffer–Wolff footprint 检查 |
| `weyl-ffi` | [`weylc quantum`](./interop-ecosystem) 的态矢量门作用、测量与 Taylor 时间步 |
| `weyl-egraph` | Pauli 字候选的批量提取 |
| `weyl-neural-rt` | [神经运行时](./llm-pass)的描述符、等变网络与图网络求值 |

## MPO 与 PEPS 张量收缩

`weylc mpo` 导出单站点 DMRG 的 MPO 作用，`weylc peps` 收缩开放边界的 2×2 PEPS，物理指标按左上、右上、左下、右下排列。将水平、垂直键维数和物理维数写入 `plaquette.json`。

```json
{"horizontal": 4, "vertical": 4, "physical": 2}
```

使用 `jit` 特性构建时，可用 `calibrate` 测量本机并将结果交给收缩规划器。`peps` 把选定的收缩步骤写入 TIR 内核数组。

```sh
weylc calibrate --backend clif -o machine.json
weylc peps plaquette.json --machine machine.json -o peps.json
```

要为 GPU 编译，请用 `cargo build -p weylc --features tilelang` 构建，并准备目标 GPU、驱动和安装了 TileLang 的 Python 环境。默认解释器是 `python3`，可用 `WEYL_TILELANG_PYTHON` 指定。以下命令将上面的张量内核编译为 CUDA PTX。ROCm 目标使用 `--target rocm -o peps.hsaco`。

```sh
weylc compile --backend tilelang --target cuda --tir-json peps.json -o peps.ptx
```

若数组包含多个内核，用 `--kernel N` 选择一个张量，编号从 0 开始。也可以直接给 `mpo` 或 `peps` 加上 `--target cuda` 或 `--target rocm`，同时导出 JSON 和设备代码。

## LLVM AOT

当内核需要在 Weyl 之外运行，或长时计算值得花几秒编译并实测选择计划时，`weylc compile` 经 MLIR 与 LLVM 把它编译为带 C 头文件和 JSON 元数据的共享库，并可在真实工作负载上搜索编译计划，详见 [MLIR 下沉](./mlir)。C ABI、Python 模块与入站库（Eigen、LAPACK、ARPACK、ITensor、HDF5）见 [`weyl-ffi`](./interop-ecosystem#weyl-ffi)。
