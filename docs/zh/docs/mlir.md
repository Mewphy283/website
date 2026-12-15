---
title: 符号中端与 MLIR 下沉
description: Weyl 如何把纯 Rust 的符号中端（SIR 与 KIR）与数值下沉分开：TIR 内核下沉为标准方言的 MLIR，由参考解释器核验，并经 LLVM 工具链预先编译。
group: 编译器与 AI 调度
subgroup: 中间表示
order: 19
---

Weyl 严格划分**符号中端（SIR + KIR）**与**数值后端（TIR → MLIR / Cranelift）**。分次非交换正规形、单项式理想截断与千万级稀疏算符项都留在纯 Rust 的符号内核中；只有当全部符号参数消去、有理系数经 CRT 与 Wang 重建完毕之后，结果才成为 `TirKernel`，进入 `weyl-mlir`。

::: info 为什么符号中端不用 MLIR
SSA 值图适合稠密张量与结构化控制流。高阶微扰展开的负载是 $10^7\text{–}10^8$ 条稀疏非交换算符串、多素数 $\mathbb{F}_p$ 累加与外存排序，逐节点分配与指针追踪不是合适的表示。
:::

## 符号中端：SIR 模板与 KIR 扁平项流

### 1. SIR：平移轨道模板与 `DeriveGraph`

SIR 把哈密顿量保留为未展开的平移轨道 `TermTemplate`，并把 `expand`、`estimate`、`compare` 等步骤编排为数据流 DAG（`DeriveGraph`）。`egg` 等价饱和与 Pass Manager（包括受沙盒约束的 LLM 调度）只作用于 SIR：

```rust
pub struct TermTemplate {
    pub name: SmolStr,
    pub coeff: ParamPoly,       // 关于 J, x, κ₁, κ₂ 的有理多项式
    pub local: LocalOp,         // 单胞内模式：(偏移, 子格点, 生成元)
    pub orbit: OrbitSpec,       // 平移群与区域（bulk / Bot / Top）
    pub tags: TermTags,         // 守恒荷、厄米性、unperturbed 标记、T_n 分次
}

pub struct DeriveGraph {
    pub nodes: Arena<PassNode>,
    pub edges: Vec<(NodeId, NodeId, ValueKind)>,
}

pub struct PassNode {
    pub pass: SmolStr,
    pub label: SmolStr,
    pub params: serde_json::Value,
    pub out_err: Err,           // 静态推导的误差标签
    pub state: NodeState,
}
```

### 2. KIR：稀疏非交换项流

当 Pass 确定团簇、扇区与阶数后，SIR 实例化为 KIR：按正规单项式排序、8 字节对齐的扁平记录流，参照 FORM 的外存归并：

```rust
#[repr(C, align(8))]
pub struct TermHeader {
    pub len: u32,       // 记录字节长，补齐到 8
    pub mono_len: u16,  // 正规单项式的字节长
    pub flags: u16,     // bit 0：i 的幂次奇偶；符号并入系数
}
// [TermHeader][coeff: [u64; K]][mono: mono_len 字节][补齐到 8]
```

系数以 Montgomery 形式在 $K$ 个 63 位素数域上同时累加。接近内存预算时，流式算子（`Multiply`、`Normalize`、`Project`、`Truncate`、`Apply`）执行 MSD 基数排序、分块溢写到磁盘，并用败者树归并；`Reconstruct` 完成 CRT 提升与 Wang 有理重建（[符号代数](./symbolic-cas)）。

## 符号-数值边界：`TirKernel`

```rust
pub enum TirKernel {
    Tensor(TensorProgram),          // 分阶段的行主序收缩（单格点 DMRG 作用等）
    AffineMap(AffineMap),           // 带命名坐标的稀疏仿射映射（IBP 约化、SDP 块）
    MatVec { basis: SectorBasis, terms: Vec<PauliTerm>, precision: Precision },
    SeriesTable { var: String, coeffs: Vec<Rational>, err: Err },
    MultiSeriesTable { vars: Vec<String>, terms: Vec<(Vec<u32>, Rational)>, err: Err },
    OperatorSeries { operator: FermionOperator, vars: Vec<String>, terms: Vec<(Vec<u32>, Rational)>, err: Err },
}
```

`MatVec` 可为实或复，精度为 `f64` 或 double-double（`Precision::DoubleDouble`，约 106 位有效数字）。缓冲区按平面排布：`[v]`、`[re, im]`、`[hi, lo]` 或 `[re_hi, re_lo, im_hi, im_lo]`。`OperatorSeries` 是 Schrieffer–Wolff 修正的一个标量系数，连同它所乘的精确正规序费米子算符。

## `weyl-mlir`

`weyl-mlir` 把 `TirKernel` 下沉为 **generic operation syntax** 形式的 MLIR，只用 `builtin`、`func`、`arith`、`math`、`memref`、`scf` 方言。没有自定义方言，它打印的每个模块都能被原版 `mlir-opt` 接受。

| 模块 | 作用 | 需要 LLVM？ |
| --- | --- | --- |
| `ir.rs`、`parse.rs` | generic 语法的数据模型、打印器与解析器 | 否 |
| `verify.rs` | 结构验证器：SSA 支配关系、操作数与结果类型、region 形状 | 否 |
| `interp.rs` | 在 `f64`/`i64` 缓冲区上运行的参考解释器 | 否 |
| `lower.rs`、`tensor.rs` | `TirKernel` → `Module` | 否 |
| `aot.rs`、`artifact.rs` | 以外部进程运行 `mlir-opt` → `mlir-translate` → `clang`；生成带 C 入口的原生制品 | 是 |
| `inprocess.rs`（特性 `melior`） | 经 MLIR C API 运行同一组 pass，由 LLVM 生成目标文件，并提供 JIT | 链接 |

### 下沉规则

| 内核 | 生成的函数 | 做法 |
| --- | --- | --- |
| `MatVec` | `@name(in…, out…: memref<?xf64>)`，每个平面一个 memref | 一个 Pauli 项把基态映到 `ket ^ xmask`，权重 `±c`，符号是 `ket` 在该项 `Z`/`Y` 掩码下的奇偶。每列的像行按不同的 `xmask` 制表一次（或按计划现算），扇区基无需哈希查找。double-double 平面用 `TwoSum` 与 FMA `TwoProd`。 |
| `SeriesTable` | `@name(x: f64) -> f64` | 在常量表上做 Horner 求值 |
| `MultiSeriesTable`、`OperatorSeries` | `@name(xs: memref<?xf64>) -> f64` | 逐项求和，单项式用连乘 |
| `AffineMap` | `@name(in, out: memref<?xf64>)` | 在常量列号与系数表上逐行做 CSR |
| `Tensor` | `@name(in, out, scratch: memref<?xf64>)` | 依次执行规划好的收缩步骤；每一步按其寄存器分块生成循环，lane 轴在最内层。中间结果依次存放在调用方提供的 `scratch` 中（`TensorProgram::scratch_len` 个元素），调用内不分配内存 |

浮点运算按 `weyl-tir` 参考求值器的顺序发出，每个 `f64` 常量都以 IEEE 754 位模式打印，因此结果**逐位相同**。扇区基最多 63 个量子比特。误差标签保留在 `TirKernel` 与制品元数据中，不写入 MLIR 文本：编译出的代码只是数值后端，永不产生 `Exact` 值。

## 检视下沉后的 IR

```bash
$ weylc dump-ir --emit mlir --order 6 examples/toric_boundary.weyl      # 全部内核：kernel_0、kernel_1、…
$ weylc dump-ir --emit llvm-ir --order 6 examples/toric_boundary.weyl   # 经 mlir-opt 与 mlir-translate
$ cargo run -p weyl-mlir --example emit                                 # 一个级数表与一个两比特 H·v
```

常量表是名为 `__weyl_tbl_<长度>_<函数>_<表>` 的私有全局量。级数 $-1 - \tfrac14 x^2$ 下沉为：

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

## 预先编译（`weylc compile`）

启用 `mlir` 特性即可使用 `weylc compile` 的 LLVM 后端。它需要同一 LLVM 安装中的 `mlir-opt`、`mlir-translate` 与 `clang`（依次在 `/usr/lib/llvm-N/bin` 中从新到旧查找，再查 `PATH`，或由 `--toolchain DIR` 指定）：

```console
$ weylc compile examples/hubbard_dimer_sw.weyl --order 4 -o hubbard.so
$ weylc compile --tir-json kernels.json -o kernels.so --kernel 0,2 -O 3
```

编译 Weyl 源文件时，`--order N` 与 `weylc run` 使用相同的规则。`N` 必须是正整数，每个展开分别取源码指定阶数与 `N` 中较小的值。上例最多计算到四阶。`--tir-json` 直接读取已生成的内核，跳过展开。

输出为共享库（加 `--object` 则为可重定位目标文件），另附 `hubbard.so.h` 与 `hubbard.so.json`。每个导出内核有一个带检查的入口：

```c
int weyl_kernel_0(const double *input, size_t input_len, double *output, size_t output_len);
/* 成功返回 0，空缓冲区返回 -1，长度不符返回 -3 */
```

JSON 记录维度、变量顺序、缓冲区布局、源系数与误差标签；对 `OperatorSeries` 还记录每个系数的费米子模式与精确算符，以便在任意参数点重建对 $H_0$ 的修正。`--tir-json` 接受 `weylc dump-ir --emit tir-json`、`weylc mpo`、`weylc sdp` 与 `weylc ibp` 导出的内核数组。Python 用 `weyl.NativeKernels.load("hubbard.so", "hubbard.so.json")` 加载制品（[互操作](./interop-ecosystem#weyl-ffi)）。

下沉 pass 是固定的：

```text
--convert-scf-to-cf --expand-strided-metadata --finalize-memref-to-llvm
--convert-math-to-llvm --convert-arith-to-llvm --convert-func-to-llvm
--convert-cf-to-llvm --reconcile-unrealized-casts
```

`clang` 以 `-ffp-contract=off` 运行且不开 fast-math，编译后的内核保持参考求值顺序。

### 编译计划搜索

`--search search.json` 在给定工作负载上实测候选计划并保留最优者，其编译选项写入 `<输出>.plan.json`，之后用 `--plan` 直接复用而无需重新搜索。一个计划包括：

- `-O0` 至 `-O3`；
- MatVec 的循环顺序（`terms_first` 或 `rows_first`）与置换存储（`table` 或 `compute`）；
- 循环处理（`automatic`、`scalar`、`unroll`）；
- 有序的保语义 MLIR pass 列表（`canonicalize`、`cse`、`loop_invariant_code_motion`、`mem2reg`）。

目标为 `execution_time`、`compilation_time`、`artifact_size` 或 `kernel_memory`。每个候选都须在工作负载上与参考求值器逐位一致。在 Linux 上，搜索在受监管的工作进程中运行，CPU、墙钟时间、内存或磁盘预算耗尽时整个进程组被终止，保留已完整测量的最优候选。在 MCP 会话中，同一搜索是 `schedule.submit` 计划末尾的 `aot.optimize` 步骤，回放时直接应用记录的计划而不重新计时。

### 进程内管线（`melior`）

启用 `melior` 特性后，`weyl_mlir::inprocess` 经 MLIR C API 运行同一 pass 管线，由 LLVM 生成目标文件，并提供 JIT，无需启动三个外部工具即可运行下沉后的内核。共享库仍由外部工具链生成，因为需要链接器。两条路径输入同一份打印出的模块，测试核对二者结果逐位一致。

::: tip 构建与测试 Weyl 不需要 LLVM
`aot.rs`、`artifact.rs`、`inprocess.rs` 之外全部是纯 Rust；需要工具链的测试在缺少工具链时自行跳过。交互运行与 ED 热循环使用 Cranelift JIT（[`weyl-jit-clif`](./llvm-cranelift)）。
:::

## 后端如何被检验

- **往返。** 解析打印出的模块得到相等的模块，再次打印得到相同文本。
- **结构。** `verify` 接受每个生成的模块，并拒绝注入了类型错误的模块，未经验证的模块不会交给外部工具。
- **差分执行。** 解释器与 `weyl-tir` 求值器逐位一致，覆盖全基与扇区基上的 MatVec（实、复、double-double）、级数、仿射映射与张量程序。
- **原生执行。** 安装了工具链时，经 C 入口调用编译出的制品并与参考逐位比较，包括复数 double-double MatVec。
