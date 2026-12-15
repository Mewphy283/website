---
title: E-Graph 等式饱和与规范改写
description: weyl-egraph 如何通过确定性等式饱和补足分次正规形、消除阶段排序缺陷、优化 SIR 到 KIR/TIR 下沉成本，并用可信内核核验 LLM 候选改写。
group: 符号计算与数值算法
subgroup: 等式饱和
order: 17
---

在 Weyl 的四层 IR 架构中，`weyl-canonical` 与 `weyl-egraph` 承担着严格互补的角色：`weyl-canonical` 在底层 KIR 项流中提供 $O(|A|+|B|)$ 的唯一规范字，追求极致吞吐；而在中层 SIR（符号模板 IR）向 KIR（团簇展开内核）或 TIR（张量网络收缩内核）下沉之前，同一物理哈密顿量往往存在**指数级数量**的代数等价写法（不同的平移轨道代表元、标量公因式提取、算符因子重排与张量收缩次序）。固定顺序的贪心改写通道极易陷入**阶段排序问题（Phase-Ordering Problem）**。`weyl-egraph` 引入**等式饱和（Equality Saturation）**，在单个紧致数据结构中同时保留全部等价形式，再由目标相关的代价函数全局提取最优表达。

| 维度 | `weyl-canonical`（正规形） | `weyl-egraph`（等式饱和） |
| :--- | :--- | :--- |
| **作用 IR 层** | KIR 扁平项流内核 | SIR 符号模板层（下沉到 KIR / TIR / Lean 前） |
| **表达能力** | 唯一规范字（一对一归约） | 多项式空间同时表示指数级等价族 |
| **信任基位置** | **可信内核（TCB）** | **不可信搜索**；输出须经 `verify_sir_equivalence` 核验 |
| **优化目标** | 吞吐（$\ge 10^7$ 项/秒）与字节唯一性 | 按目标代价函数全局最小化支撑宽度、FLOPs 或收缩秩 |

## 紧致表达等价族：E-Graph 与局部算符语言

`weyl-egraph` 基于开启了 `deterministic` 特性的 `egg` 引擎构建（位于 `weyl/crates/weyl-egraph/src/egraph.rs`）。一个 E-Graph 由若干**等价类（e-class）**组成，每个等价类包含多个语义相等的 **e-node**，而 e-node 的子节点指向等价类 ID（`Id`）而非具体子树。这种共享表示允许用多项式空间压缩指数级等价表达式。

在 SIR 局部算符层，`ENode` 定义如下：

```rust
/// 模板内的格点键：单胞偏移 (dx, dy) + 子格标签
pub type SiteKey = (CellOffset, SmolStr);

pub struct Factor {
    pub site: SiteKey,
    pub axis: PauliAxis,
}

define_language! {
    pub enum ENode {
        "word"  = Word(Box<[Id]>), // 有序算符因子乘积（空字即单位算符 1）
        "i"     = I1(Id),          // +i 乘以子等价类
        "neg"   = I2(Id),          // -1 乘以子等价类
        "neg-i" = I3(Id),          // -i 乘以子等价类
        Factor(Factor),            // 单格点 Pauli 生成元，如 X@0,1,h
    }
}
```

为保证跨机器逐位一致，饱和器不使用墙钟超时，而是以迭代轮数和节点配额封顶：

```rust
pub struct Limits {
    pub max_iterations: usize, // 默认 64
    pub max_nodes: usize,      // 默认 20_000
}

/// 饱和过程中记录的单步改写，用于构造可审计证明轨迹
pub struct Applied {
    pub rule: &'static str,    // "pauli-mul" | "sort-disjoint" | "phase-flatten"
    pub from: Id,
    pub to: Id,
}
```

每轮饱和由自定义搜索器 `Composite` 定位含 `Word` 或相位包装的等价类，并交由 `PauliRule` 在等价类内枚举目标节点并执行 `egraph.union(class, target)`。因为 `egg` 启用了确定性哈希与 `SimpleScheduler`，且每次并类后立即维护同余闭包，相同输入始终产生完全相同的饱和图、提取结果与 `Applied` 轨迹。

## AC 与分次对易改写规则集

与传统的破坏性重写（覆盖原树）不同，E-Graph 改写只做**单调并类（union）**与**同余闭包（congruence closure）**，从不丢弃任何中间等价形态。`weyl-egraph` 的规则分为两层：

### 1. 局部算符代数规则（E-Graph 内部饱和）

E-Graph 内部饱和由三条核心规则驱动。`pauli-mul` 负责合并相邻同格点因子（如 $X_s X_s \leftrightarrow 1$、$X_s Y_s \leftrightarrow i Z_s$、$Y_s X_s \leftrightarrow -i Z_s$），并在图中同时生成化简后的 `Word` 与相位节点 `I1`/`I2`/`I3`。不同格点上的因子交由 `sort-disjoint` 按结合-交换律（AC）重排，即 $A_s B_t \leftrightarrow B_t A_s$（$s \neq t$）；针对 Majorana 与 CAR 费米子扩展，则依分次对易律引入 $-1$ 相位节点 `I2` 并记录逆序符号。与此同时，`phase-flatten` 将嵌套在乘积内部的 `I1`/`I2`/`I3` 持续提升至最外层，并按 $\mathbb{Z}_4$ 模 4 折叠（例如 `i(neg(w))` $\leftrightarrow$ `neg-i(w)`），确保相位始终归一化为唯一的外层包装。

零算符是吸收且终结的：`zero-absorb` 把任何含零参数的字、相位、伴随或括号并入 `Zero`；零类不透明——节点一旦有零子类，其他规则不再改写它，零类本身也不再被展开。吸收之后零类含有自身的父节点（$0 = 0 \cdot X$），若继续展开，会把零类反馈给自身，单次迭代内无界增长。同理，`word-flatten` 直接删去单位因子，而不把它的其他写法（$1 = 1 \cdot 1$）拼接进来。提取时零与单位元（二者都是空字）分开标记：即使饱和在上限处停下、吸收尚未传到父节点，含零因子的项也提取为 `Zero`。未求值的伴随或括号永远不会提取成字，其计数饱和而不回绕。

### 2. SIR 模板级规范改写规则（`KNOWN_RULES`）

在 E-Graph 提取之后，模型级改写流水线进一步应用记录在 `weyl-egraph/src/proof.rs` 中的规范规则：

| 规则标识 | 作用域 | 代数含义 |
| :--- | :--- | :--- |
| `pauli-mul` / `sort-disjoint` / `phase-flatten` | E-Graph 局部字 | Pauli 乘积归约、异格点交换、$\mathbb{Z}_4$ 相位扁平化 |
| `phase-fold` | 模板系数 | 将算符外层相位 $\pm 1, \pm i$ 吸收进参数多项式 `ParamPoly` |
| `orbit-shift` | 平移轨道 | 将同一平移等价类内的模板偏移归一化到字典序最小代表元 |
| `coeff-normal` / `drop-zero` | 线性组合 | 规范化多参数多项式系数并删除恒零模板 |
| `merge-coeff` / `factor-scalar` | 模型级 SIR | 合并相同规范字的模板系数，或提取公共标量因子减少下沉项数 |
| `external-candidate` | MCP 沙盒 | 来自外部或 LLM `weyl.rewrite.propose` 的未信任候选改写 |

### 搜索重写规则顺序

启用 `mlir` 特性后，`evolve` 可以在同一份 SIR 上比较多种规则顺序。它会核验候选重写，再比较所选顺序与默认顺序生成的数值内核、级数和观测量。输出文件是规则名组成的 JSON 数组，可由 `run` 直接读取。

```sh
weylc evolve examples/toric_boundary.weyl -o rules.json
weylc run examples/toric_boundary.weyl --rule-priority rules.json
```

## 代价函数与 SIR $\to$ KIR / TIR 最优提取

饱和终止后，`egg::Extractor` 在每个等价类上递归求解最小代价代表元。不同下游后端只需替换 `CostFunction` 实现，即可从同一个饱和 E-Graph 中提取各自最优的表达，彻底规避阶段排序冲突：

| 下游目标 | 代价函数主指标 | 物理与计算收益 |
| :--- | :--- | :--- |
| **SIR $\to$ KIR（微扰展开）** | $\text{cost}(w) = (|\mathrm{supp}(w)|,\ \text{phase\_depth},\ \text{lex\_rank})$ | 最小化算符支撑宽度与模板数量，直接缩减 pCUT 连通团簇的最大枚举长度 |
| **SIR $\to$ TIR（张量网络）** | $\text{cost}(e) = \sum_{\text{contract}} \text{FLOPs}(e) + \lambda \cdot \max \chi_{\text{rank}}$ | 联合优化收缩次序、中间张量秩与键维 $\chi$，避免局部贪心导致的内存尖峰 |
| **弦图 SIR $\to$ Lean 4** | 最小非平凡重写步数 | 缩短导出到 Mathlib `MonoidalCategory` 的等式证明链长度 |

以下展示了 SIR $\to$ KIR 支撑最小化代价函数的核心实现：通过字典序元组优先压缩算符支撑长度（避免产生不必要的长程团簇），其次最小化嵌套相位深度，最后以确定性词序打破平局：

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

::: info 为什么等式饱和能消除阶段排序缺陷？
在传统编译器中，“先提取公因式再做轨道平移”与“先轨道平移再合并同类项”往往相互阻塞：未对齐的平移模板看不出它们属于同一轨道，提前合并又可能错过更优的张量分解。等式饱和让所有规则同时在 E-Graph 中并发探索，直到达到不动点或节点上限，再由全局 `Extractor` 一次性选出总代价最低的组合。
:::

## 可信等价核验与 LLM 候选改写沙盒

Weyl 严格遵循 **de Bruijn 准则**：**E-Graph 搜索引擎与 LLM 均不在可信计算基（TCB）内**。无论是内置等式饱和还是 LLM 通过 MCP 工具 `weyl.rewrite.propose` 提交的 SIR 候选改写，都必须通过 `weyl-egraph/src/proof.rs` 中的独立可信核验器 `verify_sir_equivalence`：

```rust
pub struct EquivalenceProof {
    pub steps: Vec<ProofStep>, // 逐步改写轨迹 (rule, template, before, after)
    pub verified: bool,        // 仅在 verify_sir_equivalence 通过后置为 true
}

pub enum RewriteRejection {
    UnknownRule(String),                                  // 轨迹引用了内核未知的规则名
    NotEquivalent(Box<NormalFormCounterexample>),         // 精确的正规形反例
    TypeNotPreserved(Box<TypeMismatchCounterexample>),    // 哪条不变量被破坏、期望值与实际值
}
```

核验器在每次重写时都会执行两项不可绕过的运行时检查（保持性对 Pauli 重写与项流合并的模型已在 Lean 中证明，见[类型系统](./type-theory#_8-1-lean-中证明的结果) §8.1；e-graph 重写本身逐次检查）。首先是精确正规形差为零的比对：核验器把改写前后的 `SirModel` 分别按 `NormalKey` 展开为精确参数多项式 `ParamPoly` 的线性组合，逐键确认 $M_{\text{before}} - M_{\text{after}} \equiv 0$，任何数值裁判（如 ED 一致性）都**绝不能**替代这一精确核验：

```rust
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct NormalKey {
    pub region: RegionClassId,               // 所在平移区域类
    pub is_unperturbed: bool,                // 属于 H₀ 还是微扰 V
    pub word: Vec<(i32, i32, SmolStr, u8)>,  // 规范排序后的局部算符字
}
```

其次是静态类型标签保持检查：核验器重新核对输出模板的 `GradeSet`、`Herm` 与 `SuppTemplate`，确保改写既不破坏物理属性，也不放大误差分级 $\varepsilon$。

以下是 LLM 通过 `weyl-mcp` 提交未信任候选改写并被内核核验的典型载荷：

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

编译器忽略 `rationale` 文本，仅把 `before`/`after` 交由 `verify_sir_equivalence` 做精确正规形比对；若差不为零则返回 `RewriteRejection::NotEquivalent`，若破坏厄米性或分次标签则返回 `RewriteRejection::TypeNotPreserved`。

### 拒绝时的反例（CEGAR 反馈）

拒绝不只是一句字符串。`RewriteRejection::counterexample()` 返回以原模型表述的 `RewriteCounterexample`，`weyl.rewrite.propose` 把它回传给提案方，下一次提案可以针对具体反例修正：

| `kind` | 内容 |
| --- | --- |
| `normal_form_mismatch` | 区域类、`H0`/`V` 部分、规范 Pauli 字（单位算符为空串）、期望与实际的精确系数，以及精确差 `got − expected`（实部、虚部均为有理数） |
| `type_mismatch` | 模板、失败的检查（`hermiticity`、`region`、`pauli_grade`、`geometry_or_topo`、`delta_q`）、期望值、实际值、说明 |
| `unknown_rule` | 被引用的规则名与完整的 `KNOWN_RULES` 列表 |

对上面的提案，内核保留了多出来的 $i$ 相位，并把它报告为某个字上的系数不符：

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

反例只给提案方提供信息，不能写入任何东西：模板保持不变，下一个候选仍走同一套检查。

## 端到端示例：SIR 模板饱和与认证

假设用户或自动展开生成了一个未化简的局部边界算符模板乘积：

$$T = \big(X_{(0,0),d} \, Z_{(1,0),h}\big) \cdot \big(Y_{(0,0),d}\big)$$

在入图与饱和阶段，`ENode::Word([X@0,0,d, Z@1,0,h, Y@0,0,d])` 进入 E-Graph 后，`sort-disjoint` 先将异格点因子重排为 `[X@0,0,d, Y@0,0,d, Z@1,0,h]`，继而 `pauli-mul` 将同格点 `X·Y` 归约为 `I1(Z@0,0,d)`，再由 `phase-flatten` 将 `i` 提到最外层得到 `I1(Word([Z@0,0,d, Z@1,0,h]))`。随后的提取与轨道规范化阶段中，代价函数选出支撑长度为 2（而非 3）的最简字 `i · Z@0,0,d Z@1,0,h`，`phase-fold` 将因子 $i$ 折叠进模板复系数并记录完整的 `ProofStep` 序列。最后，`verify_sir_equivalence` 独立计算原模板与新模板的 `canonical_word` 与 `ParamPoly`，确认两者完全相等且 `Herm` 标签一致后，置 `verified = true` 并放行进入 KIR 下沉。

`weylc run` 在调度前对每个哈密顿量拆分（模型本身，或每个 pCUT 展开各自的拆分）执行一次上述流程。候选只有在核验器确认、且模板数与因子代价不超过输入时才会采用，否则保留输入。JSON 报告在 `pipeline.rewrites` 下记录每份证明，以展开名为键；没有展开时键为 `model`。`dump-ir --emit sir` 与独立的 ED 预言机使用 HIR 的直接下沉结果。
