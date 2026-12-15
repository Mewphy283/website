---
title: LLM Pass 与 MCP 沙盒
description: 详解 Weyl 如何通过 weyl-mcp 与 weyl-neural-rt 将大语言模型封装为不可信的超优化与策略提案 Pass：最小权限工具面、提案-验证闭环、认知标签擦除与字节级离线重放。
group: 编译器与 AI 调度
subgroup: AI 调度
order: 21
---

在高阶微扰展开、团簇分片、IBP 主元排序与编译计划中，搜索空间与调度策略往往高度依赖物理直觉。Weyl 允许接入大语言模型（LLM）辅助这些复杂决策，但 LLM 只是一个不可信的策略提案 Pass，不能直接写入代数内核。

哪怕把 LLM 替换成一个纯随机调度器，Weyl 最终发布的计算结果要么与精确解**逐位一致**，要么被可信内核或独立裁判明确拒绝——LLM 永远无法伪造哪怕一个有理数系数。

::: warning LLM 的提案不带误差标签
LLM 提交的候选重写不会以“待验证”的状态进入推导。可信内核先检查候选 SIR 与现有模板是否等价（E-Graph 等价证明，或两者在正规形下完全相同，且几何、拓扑数据和 ΔQ 选择定则不变）：通过就替换，不通过就拒绝。因此 `EpiSource` 里没有 LLM 这一来源，被接受的重写和手写的模板没有区别。
:::

## 能力受限的 MCP 工具面（`weyl-mcp`）

`weylc mcp` 通过标准输入输出提供 MCP 服务。多个文件共享会话预算，`weyl.workspace` 的 `list`、`load`、`select` 和 `log` 操作分别用于列出文件、载入具名源码、切换活动输入和读取活动日志。

```sh
weylc mcp examples/quantum_double_boundary.weyl examples/ribbon_composition.weyl
```

| MCP 工具名 | 权限方向 | 能力边界与用途 |
| --- | --- | --- |
| `weyl.check`, `weyl.run` | 编译 | 检查提交的源码或按指定目标和参数运行 |
| `weyl.query` | 只读 | 检查重写、估算计划、解释决策或查看待证条件 |
| `weyl.diagram`, `weyl.theorem`, `weyl.replay` | 验证 | 推导图等式、检查库定理或重放 JSONL |
| `weyl.graph.inspect` | 只读 | 检查 `DeriveGraph` 各节点的执行状态、误差标签与裁判结论 |
| `weyl.ir.stats` | 只读 | 读取 SIR/KIR 的峰值项数、峰值内存、外存溢写字节数与团簇数 |
| `weyl.passes.list` | 只读 | 列出当前可用 Pass 及其参数的 JSON Schema（即 LLM 可触碰的全部参数空间） |
| `weyl.schedule.submit` | 调度 | `targets` 可按 Pass 名或节点标签选取目标及依赖。省略时执行整个图 |
| `weyl.run.telemetry` | 只读 | 拉取结构化遥测记录流与确定性诊断 `hints` |
| `weyl.rewrite.propose` | 重写提案 | 提交 SIR 候选重写；仅当可信内核验证精确代数等价后生效（数值裁判不能放行） |
| `weyl.budget.status` | 只读 | 查询当前会话剩余的 CPU 时、墙钟分钟、内存、磁盘与动作次数配额 |
| `lean_goal_state`、`lean_apply_tactic`、`lean_search_lemma`、`lean_check` | 证明提案 | 为 `theorem` 的断言搜索证明：Lean 接受的策略才保留（拒绝 `sorry`、`native_decide` 与新公理）；只有 `lean_check` 重新检查整个文件并审计公理后，断言才算得证。每次调用记为一个 `lean.tool` 动作 |

计划可用的 Pass 取决于当前活动输入，`weyl.passes.list` 返回的正是这一集合：

| 输入 | Pass |
| --- | --- |
| `.weyl` 程序 | `pcut.coeffs`、`cluster.eval`、`sw.expand`、`sw.observables`、`series.dlog_pade`、`oracle.free_fermion`、`oracle.ed`、`oracle.sw_spectrum`，以及由 `require` 语句生成的 `gate.uncertainty` / `gate.fallback` 门控 |
| IBP 关系或积分族 | `ibp.reduce`（单个主元计划）或 `ibp.optimize`（在至多 32 个计划中实测选优） |
| 内核数组（`dump-ir --emit tir-json`） | `aot.optimize`，张量内核可先用 `tensor.replan` 规划收缩 |
| 神经工作负载（`--neural-runtime`） | `neural.evaluate` |

启用 `mlir` 特性时，程序或 IBP 的计划末尾可加 `aot.optimize`（[编译计划搜索](./mlir)）。可调参数包括展开阶数的推进节奏、团簇枚举顺序与分片、素数域个数 $K$、内存预算、ED 的柱面尺寸与扇区、重试策略、主元顺序与消元上限。

## 提案-验证闭环与动作 Schema

LLM 与编译器之间的每一次交互都遵循严格的**提案–验证闭环**。首先，LLM 通过 `weyl.graph.inspect`、`weyl.ir.stats` 与 `weyl.budget.status` 观测当前编译图状态与资源余量，据此构造符合 `weyl.action` 规范的动作信封（`schedule.submit` 或 `rewrite.propose`）。收到提案后，`weyl-mcp` 先执行静态校验与预算扣减：拒绝任何未知字段（`#[serde(deny_unknown_fields)]`），校验 `Pass::Params` 的 JSON Schema，并核对 `SessionBudget`（CPU 时、墙钟时间、内存、磁盘与动作次数上限）。

校验通过的动作随即交由内核或裁判验证。若动作为 `rewrite.propose`，它只能作用于 SIR 模板层，必须由可信内核检查 E-Graph 精确等价证明，或验证局域模板之差在正规形下精确为零——ED 等数值一致性绝不能放行符号重写，未通过的提案会被干净丢弃，不污染任何状态。若动作为 `schedule.submit`，则由 Pass Manager 执行调度计划并触发相应的自由费米子、ED 或 Lean 4 裁判。

```rust
// crates/weyl-mcp/src/lib.rs — 沙盒动作信封与会话预算
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct SessionBudget {
    pub cpu_hours: f64,      // 默认 1.0
    pub wall_minutes: u64,   // 默认 15
    pub max_mem_gb: u32,     // 默认 16
    pub max_actions: u32,    // 默认 64
    pub max_disk_gb: u32,    // 默认 64（缓存与溢写块上限）
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ActionEnvelope {
    pub targets: Vec<String>,
    pub schema: String,          // 必须为 "weyl.action/v1"
    pub kind: ActionKind,        // schedule.submit | rewrite.propose | lean.tool
    pub graph: String,           // 目标 DeriveGraph 标识与哈希
    pub plan: Vec<PlannedStep>,  // Pass 节点与参数列表
    pub rationale: Option<String>, // 仅写入日志供人审阅，编译器从不解析
    pub budget: ActionBudget,    // 单次动作子预算
}
```

### 典型 `weyl.action` 调度提案

用 `weyl.graph.inspect` 返回的图标识替换示例里的 `graph`。仅指定 `targets` 时，依赖节点使用源码默认参数。

```json
{
  "schema": "weyl.action/v1",
  "kind": "schedule.submit",
  "graph": "toric_boundary@a1b2c3",
  "targets": ["oracle.free_fermion"],
  "budget": { "cpu_hours": 0.5, "wall_minutes": 10 }
}
```

### 符号重写提案（`rewrite.propose`）与精确验证

当 LLM 建议通过局域幺正变换或代数恒等式化简 SIR 模板时，它提交 `kind: "rewrite.propose"` 并附带候选 `SirModel`。编译器不信任任何自然语言说明，而是立即触发 `weyl-egraph` 与 `weyl-canonical` 验证模板之差在正规形下是否精确为零：

```json
{
  "schema": "weyl.action/v1",
  "kind": "rewrite.propose",
  "graph": "toric_boundary@a1b2c3",
  "plan": [],
  "rationale": "combine symmetry-equivalent boundary plaquettes before cluster enumeration",
  "budget": { "wall_minutes": 2 }
}
```

检查通过，重写被采纳；检查失败，提案被拒绝，原有模板不变。拒绝结果附带结构化的 `counterexample`：系数不符的精确正规形字、被破坏的类型不变量，或未知的规则名（见 [E-Graph 重写](./egraph-rewriting)）。被拒绝的提案仍算作一次已执行的动作，写入日志并计入次数。

## 确定性遥测与结构化反馈（`weyl.telemetry`）

当调度或验证失败时，编译器向 LLM 返回结构化的 `weyl.telemetry` 诊断记录。其中的 `hints` 字段完全由编译器内部的**确定性规则**生成（例如记录某阶首次出现的团簇长度、首次启用的 $T_n$ 通道或内存溢写阈值），不依赖任何外部大模型生成：

```json
{
  "schema": "weyl.telemetry/v1",
  "run_id": "r-000173",
  "node": "cluster.eval",
  "status": "oracle_failed",
  "ir": { "layer": "KIR", "terms_peak": 48211033, "bytes_peak": 21474836480, "spill_bytes": 0, "clusters": 13 },
  "timing_ms": { "wall": 412000, "normalize": 155000 },
  "err": { "trunc": { "kind": "Box", "x": 13 }, "epi": null },
  "oracle": {
    "kind": "ed",
    "verdict": "fail",
    "observable": "gap",
    "sectors": { "vacuum": { "momentum": "0", "wilson_top": 1 }, "excitation": { "momentum": "pi", "wilson_top": -1 } },
    "residual_slope": 8.9,
    "expected_slope": 13.0,
    "precision": "double-double",
    "size_L": 16,
    "first_bad_order": 8,
    "counterexample": {
      "kind": "ray_residual",
      "observable": "gap",
      "ray": ["x"],
      "size_l": 16,
      "height_w": 4,
      "fit_window": [0.05, 0.2],
      "fitted_slope": 8.9,
      "expected_slope": 13.0,
      "first_bad_order": 8,
      "worst_point": { "t": 0.2, "residual": 3.1e-9, "numerical_error": 4.0e-15 }
    }
  },
  "hints": ["terms at order 8 involve clusters of length 9 for the first time"]
}
```

预言机拒绝推导时，`oracle.counterexample` 给出以原问题表述的具体反例（`OracleCounterexample`，以 `kind` 区分）。与 `hints` 一样，它来自预言机，不来自 LLM：

| `kind` | 预言机 | 反例内容 |
| --- | --- | --- |
| `coefficient_mismatch` | 闭式参考解（如自由费米子） | 可观测量、阶数、可选的跃迁距离 $\delta$、精确的 `got`、`expected` 与 `difference` |
| `ray_residual` | ED | 可观测量、射线、$L$、$W$、拟合窗口、拟合与期望斜率、首个坏阶、残差最大的采样点 $t$ 及其残差与数值误差 |
| `sw_block_violation` | Schrieffer–Wolff（模 $p$） | 违反的条件、出问题的单项式与阶数、块维数、Fock 态比特、素数 |
| `sw_trace_mismatch` | Schrieffer–Wolff（模 $p$） | 权重字、幂次 $k$、阶数、块维数、射线、素数，以及两边的迹 $\mathrm{Tr}(w H^k)$、$\mathrm{Tr}(w H_{\mathrm{eff}}^k) \bmod p$ |

## 哈希链日志与字节级离线重放（`weylc replay`）

科学计算必须完全可复现，不能因为 LLM 的温度采样、权重更新或云端 API 下线而无法重现历史结果。`weyl-mcp/src/replay.rs` 为每个 MCP 会话维护一份追加写（append-only）的 JSONL 重放日志（`weyl.replay`）。日志首行为 `ReplayHeader`，完整记录源程序全文、`source_sha256` 与 `SessionBudget`；此后每条被接受的动作追加一条链式 `ReplayEntry`，包含序号 `seq`、仅作审计而不参与计算的时间戳 `unix_ms`、动作内容、候选 SIR，以及串联前序状态的哈希链：

$$\text{input\_sha256}_k = \operatorname{SHA256}\!\left(\text{source\_sha256} \,\|\, \text{result\_sha256}_{k-1} \,\|\, \text{action}_k\right)$$

借助这份日志，运行 `weylc replay run.jsonl` 即可在完全无 LLM 的离线环境中复现整个推导：编译器直接从日志恢复源码并按序重演每条动作，逐条比对 `result_sha256`，任何单字节偏差都会立即报错。

用 `weylc replay run.jsonl --evidence evidence.json` 导出 `weyl.evidence`。`claims` 记录声明及诊断，`runs` 记录运行状态、裁判结论与证明结果。查看 `obligations.pending` 可找到仍需处理的条件，已解决的条件列在 `obligations.resolved`。

```rust
// crates/weyl-mcp/src/replay.rs — 追加写哈希链重放日志结构
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ReplayEntry {
    pub seq: u64,
    pub unix_ms: u64,                             // 审计时间戳（不参与计算）
    pub input_sha256: String,                     // 串联 source + prev_result + action
    pub action: ActionEnvelope,
    pub candidate: Option<serde_json::Value>,     // rewrite.propose 携带的候选 SIR
    pub run_id: String,
    pub result_sha256: String,                    // 规范化结果文档的 SHA-256 摘要
}
```

## 神经势运行时与置信度门控（`weyl-neural-rt`）

`weyl-neural-rt` 把同一条“不可信加速器”原则用于神经势。它引入的自由度是分子构型（原子种类与笛卡尔坐标）；能量是原子能量之和，每个原子能量是一个作用在其邻域径向与角向（Behler G4/G5）对称函数上的小网络，力是该能量的精确梯度。模型是若干个独立拟合的网络组成的**委员会**，以 JSON 存储；`train::fit` 可由参考能量确定性地拟合出一个。委员会也可以由 $O(3)$ 等变消息传递网络组成，其 Clebsch–Gordan 耦合来自 `weyl-rep`。启用 `onnx` 特性时，某一原子种类的网络可以是由 ONNX Runtime 执行的 ONNX 模型（从 `ORT_DYLIB_PATH` 或系统库加载）；ONNX Runtime 不做微分，因此计算图须同时输出对输入的梯度。固定批次的描述符、等变网络与稠密网络求值可在 GPU 上运行（[GPU 计算](./llvm-cranelift#gpu-计算-wgpu)）。

神经网络预测的 `Evaluation` 带有 `Err::epistemic` 分级，来源为 `NeuralPotential { model }`。`RuntimeUncertainty` 保存各成员的预测值。至少有两个成员时，运行时还会报告能量方差。只有一个成员时，`sigma2` 为空，若要求检查能量或力的离散度，运行时会报告 `SpreadUnavailable`。

`Runtime::evaluate` 会检查离散度阈值和描述符的训练范围。硬阈值检查失败时直接拒绝样本。软阈值检查失败或描述符超出训练范围时，运行时调用已配置的 `Reference`，并记录结果来源和回退原因。未配置参考计算时，运行时拒绝该样本。

测试中用四个网络的委员会拟合 Morse 三聚体。在训练范围内，预测被接受且足够准确。三个范围之外的分子全部交给回退，没有回退时全部被拒绝。

### 表层 `require` 门控：硬门控、软门控与逐轴力门控

门控阈值可以用 `.weyl` 表层语法书写，目标是量纲为能量或力的物理 `given` 声明：

```weyl
model neural_gate_demo
given E : energy ± σ from neural potential demo
given F : force ± σ from neural potential demo
require uncertainty of E < 10⁻³ eV/atom otherwise fallback_dft
require uncertainty of F_x < 2.5 × 10⁻⁴
```

`extract_surface_gates`（weylc/src/neural.rs）先解析并精化该文件，再把每条 `require uncertainty` 转为 `SurfaceGatePolicy`。`RuntimeSpec::apply_surface_gate` 把每条策略装入运行时的 `Gate`。两步都按失败即拒绝处理：

- 源码有错误、阈值无法读取，或目标不是已声明的能量或力，都报错。门控绝不会被跳过或猜测。
- 带单位的阈值换算到运行时声明的模型 `units`。例中 10⁻³ eV/atom 换算为 1 meV/atom。运行时未声明模型单位时报错。
- `otherwise <action>` 必须指向运行时已配置的回退。指向别的回退，或运行时没有回退，都报错。

两种写法的行为不同：

- **硬门控**（不带 `otherwise` 的 `require`）。该物理量的违反就是错误，即使别的门控配置了回退也一样。
- **软门控**（`require … otherwise <fallback>`）。违反时把该构型交给回退。

同一物理量有多条 `require` 时，取最严的阈值。比较是严格的（`σ < t`），所以相等算违反，NaN 离散度也算违反。

笛卡尔分量 `F_x`、`F_y`、`F_z` 通过 `F` 的声明确定量纲。它只门控该轴：取该轴上各原子标准差的最大值与阈值比较，其余轴保持不变。

`Runtime::evaluate` 按固定顺序检查，因此硬违反绝不会被同时出现的软违反掩盖：

1. 硬能量。
2. 硬逐轴力。
3. 硬总力。
4. 超出训练域。
5. 软能量。
6. 软逐轴力。
7. 软总力。

第一个违反决定结果。硬违反是错误，其余违反都交由回退作答，结果中记录原因。

门控已接入 MCP 沙盒：

```bash
weylc mcp configs.json --neural-runtime runtime.json --neural-gates gates.weyl
```

使用这些参数时，`configs.json` 被读作构型列表。在 MCP 的 JSON 输入 `{"neural": {…, "gates": "<.weyl 源码>"}}` 中，门控在 `RuntimeSpec::check` 之前应用。

::: warning 未接通的部分
分子构型不是表层语言中的种类：`.weyl` 文件只提供门控策略，构型来自 JSON。
:::

```bash
# 1. 启动受预算约束的 MCP 沙盒会话并记录重放日志
$ weylc mcp examples/toric_boundary.weyl \
    --log run.jsonl --cpu-hours 1 --wall-minutes 15 --max-actions 64

# 2. 在完全离线、无 LLM 环境中逐位重放并核验哈希链
$ weylc replay run.jsonl --evidence evidence.json
```

::: tip 无 LLM 基线调度器
Weyl 永不把 LLM 作为运行前提。`weylc` 内置了确定性启发式调度器（按阶数逐一推进、失败即停），能够独立跑完整个 Stage A，并在 CI 中与随机调度、LLM 调度共同参与三方一致性评测：三者允许在墙钟时间与尝试次数上不同，但最终发布结果必须字节完全一致。
:::

### 三种调度器的对比与回归测试

Weyl 在夜间验证管线中对同一物理任务运行三种调度器，并比对结果哈希，作为“LLM 不影响结果”的回归测试：

| 调度策略 | 决策来源 | 允许差异维度 | 强制不变式 |
| --- | --- | --- | --- |
| 内置启发式调度器 | 固定规则（逐阶推进） | 墙钟时间、内存峰值 | 独立完成 Stage A |
| 随机调度器 | 固定种子伪随机合法动作 | 裁判失败次数、动作步数 | 接受结果与基线**逐位一致** |
| LLM MCP 调度器 | 外部大模型经 `weylc mcp` | 墙钟时间、分片效率、重试策略 | 接受结果与基线**逐位一致**；可离线重放 |

一旦任意调度器产出与金标准存在 1 字节差异，或未通过验证的 `rewrite.propose` 污染了 `DeriveGraph`，CI 将直接阻断合并。
