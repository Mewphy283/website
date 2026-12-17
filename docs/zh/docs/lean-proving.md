---
title: Lean 4 定理证明后端
description: weyl-lean 架构、四步验证流水线、Weyl 到 Lean 4 / Mathlib 的非信任翻译、策略搜索沙盒、公理审计与端到端证明示例。
group: 编程语言与形式化
subgroup: 形式化验证
order: 14
---

Weyl 的核心类型检查器 $\lambda_{\mathrm{Weyl}}$ 将自身严格限制在可判定的指标与精化片段内。然而，理论物理推导中大量关键命题是**全称量化的代数或范畴恒等式**——例如“对任意有限群 $G$ 与子群 $H$，带状边界算符 $A_H$ 满足幂等律与模不变性”或“对任意 $G, K$ 有 $[A_v^K, T_l^K] = 0$”。这些命题无法由有限实例枚举穷尽，也不应把一般依赖类型引入核心类型检查器而破坏可判定性。Weyl 通过编排层 crate `weyl-lean` 将它们路由至 Lean 4 定理证明后端。

::: info 为什么不直接用 Lean 4 作为 Weyl 核心？
Lean 4 的强项是在公理封闭系统中提供最小信任基的内核级证明，而 Weyl 的主战场是 $10^7 \sim 10^8$ 项的确定性级数展开、外存归并、截断误差传播与 ED 数值裁判——后两者在物理上本就不是“定理”。因此，Weyl 采用**互补分工**：核心数值/符号内核保持在 Rust 中以精确掌控内存布局与 SIMD，Lean 4 作为独立的**定理证明后端**，专门处理全称命题、弦图等式链与类型系统元理论。
:::

## `weyl-lean` 架构与四步验证流水线

`weyl-lean` 位于编排层（依赖 `weyl-types` 与 `weyl-mcp`，绝不进入数值内核依赖链）。每条 `theorem` 声明在 `weyl-lean/src/lib.rs` 中严格按以下四步流水线执行：

```rust
pub struct InstanceComparison {
    pub group: String,
    pub claim: String,
    pub holds: usize,
    pub fails: usize,
    pub skipped: usize,             // 系数超出 Q 的上闭链实例跳过 Lean decide
    pub disagreement: Option<String>,
}

pub enum ClaimStatus {
    Proved(ProofReport),            // 通过独立 Lean 内核 + 公理审计
    Unproved(ProofReport),          // 预算耗尽，保留剩余子目标供人工接手
    Assumed { cite: String },       // axiom cite(...)，作为未证假设向下游传播
}

pub enum TheoremStatus {
    /// 第 1 步：有限群精确求值发现反例，直接终止，不启动 Lean
    Refuted(eval::Counterexample),
    /// 第 3 步：双边实例比对失败，说明翻译器本身有误
    TranslationMismatch(InstanceComparison),
    /// 第 4 步：逐条 claim 给出 Proved / Unproved / Assumed 状态
    Checked(Vec<(String, ClaimStatus)>),
}
```

流水线首先执行有限群快速证伪（`eval::falsify`）：在调用 Lean 之前，先由 Weyl 的 Exact 内核在 `falsify` 子句列出的有限群（如 $S_3, D_4, Q_8, A_4$）上逐一精确求值，一旦发现反例便立即返回 `TheoremStatus::Refuted`，以极低开销挡掉错误猜想。通过证伪的每条 `claim` 随后进入形式翻译阶段（`translate::translate_claim`），被转换为 `WeylLib` 中的 Lean 4 定理签名 `LeanStatement`，同时生成一份人类可读的“Weyl 表达式 $\leftrightarrow$ Lean 表达式”对照表。

由于**翻译器不在信任基内**，第三步引入双边实例比对（`compare_instances`）以防止“证明了一个翻译错的命题”：后端把每个 `falsify` 实例的 Cayley 乘法表注入 Lean，要求 Lean 内核对具体实例用 `decide` 判定真假，并与第一步 Weyl 内核的求值结果逐例比对，同时运行 `#print axioms` 审计实例证明；任何分歧都会触发 `TranslationMismatch` 并中止搜索。最后一步在隔离沙盒中进行策略搜索与内核认证（`prove::search` 与 `Sandbox::check`），所有候选 tactic 序列均写入审计日志，唯有通过独立全新 Lean 进程完整类型检查且公理审计合规的证明，才返回 `ClaimStatus::Proved`。

## 从 Weyl HIR/SIR 到 Lean 4 / Mathlib 的翻译

`weyl-lean/src/translate.rs` 将物理概念系统映射到 Mathlib 与 Weyl 维护的 `WeylLib` 结构上：

| Weyl 语法 / IR 概念 | Lean 4 / Mathlib 目标表示 | 说明 |
| :--- | :--- | :--- |
| `G : finite group` | `(G : Type) [Group G] [Fintype G] [DecidableEq G]` | 标准有限群类型类约束 |
| `H : subgroup of G` | `(H : Subgroup G) [DecidablePred (· ∈ H)]` | 带可判定成员资格的子群 |
| `μ : 2-cocycle on H` | `groupCohomology.cocycles₂ H (Units K)` | Mathlib 群上同调 2-上闭链 |
| `Ribbon(G)` 与基 $F[g, h]$ | `WeylLib.RibbonAlg G K` | $G \times G \to K$ 的有限支撑代数，$K = \mathbb{Q}(\zeta_n)$ |
| `1/\|H\| Σ_{h₁,h₂∈H} F[h₁,h₂]` | `Ribbon.boundary H` ($A_H$) | 翻译器识别规范模式并经双边比对验证 |
| `1/\|H\| Σ alt_μ(h₁,h₂) F[h₁,h₂]` | `Ribbon.twisted H μ` | 扭曲边界算符，$\mathrm{alt}_\mu(g,h) = \mu(g,h)/\mu(h,g)$ |
| `1/\|G\| Σ_{h∈G} F[1,h]` | `Ribbon.vacuum G` ($\Omega$) | 真空投影算符 |
| 弦图 SIR 重写链 | `MonoidalCategory` / `BraidedCategory` 等式链 | 相干性步骤交由 Mathlib `coherence` 处理 |

::: warning 翻译器的非信任原则
在 `translate::recognize` 中，将显式求和式识别为库符号 `Ribbon.boundary H` 或 `Ribbon.vacuum G` 属于启发式优化。因为 Weyl 内核在 `eval::evaluate_claim` 中严格按字面求和求值，而 Lean 在 `compare_instances` 中对翻译后的目标求值，任何模式识别错误都会在具体非阿贝尔群（如 $S_3, Q_8$）上暴露为 `TranslationMismatch`。
:::

## 证明义务提取与自动化策略流水线

`weyl-lean` 支持两种证明来源：`prove automatically within <budget>` 与显式引用的 `axiom cite("...")`（后者会被标记为 `ClaimStatus::Assumed` 并作为未证假设向下游传播）。对于自动证明，沙盒暴露与 `weyl-mcp` 同协议的四个工具：`lean_goal_state` 用于查询当前未闭目标的局部上下文与假设类型；`lean_apply_tactic` 在当前目标上试运行单步或复合 tactic，返回剩余子目标、诊断或超时；`lean_search_lemma` 按类型签名在 `WeylLib` 与 Mathlib 索引中检索候选引理；`lean_check` 则启动独立 Lean 进程对完整证明文件做终审。

策略调度内置两种运行模式。录制回放模式（`--policy recorded`）按确定性脚本依次重放已录制的 tactic 序列，主要用于 CI 回归与版本升级验证。策略组合模式（`--policy portfolio`）则在固定预算内分层推进自动化流水线：先以 `simp [Ribbon.mul_def, Ribbon.S_def, Ribbon.T_def]` 展开代数定义并做有限求和重指标（`Finset.sum_mul`、`Equiv.mulLeft`），再组合 `ring`、`abel`、`field_simp` 与 `WeylLib` 专用化简集（如 `Ribbon.card_inv_mul_card`）闭合目标；遇到一般性高阶目标时，再接入受预算约束的 LLM 策略提议器。

每次尝试都会以追加方式记录到 `<dir>/<theorem>.<claim>.jsonl`，保存时间戳、目标哈希、tactic 文本与残余目标状态，确保整个搜索过程完全可审计与可重放：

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

## 弦图 SIR 下沉与类型系统元理论形式化

除有限群带状代数恒等式外，`weyl-lean` 还检查弦图推导链，`WeylLib` 则形式化 $\lambda_{\mathrm{Weyl}}$ 的元理论。

### 弦图推导链

弦图推导链由 `weylc diagram`、`weyl-egraph::diagram` 与 `weyl-lean::diagram` 协同完成。一个弦图理论由签名（对象、生成元）、规则、命题与解释组成。弦图按层存储，每层是夹在若干条线之间的一个节点；开超图是由它导出的视图。允许的步骤只有两种：交换两个不共线的相邻层，或把规则一侧的一次出现替换为另一侧。对辫结签名，辫结自身的定律（相消、对每个生成元与每个交叉的自然性——由此得到 Yang–Baxter 方程）会作为规则自动生成。证明就是步骤序列，可自动找到，也可由外部提议，但一律重放检查。通过模型检验的每个目标都会报告所用策略：同一二元生成元的重复作用直接重新加括号，使用交换以及任一方向上允许的结合律；其他目标交给 e-graph 搜索，以层位移或线直径引导。`--egraph` 强制使用 e-graph 搜索。每一步导出为 Mathlib `MonoidalCategory` / `BraidedCategory` 中的三行 `calc`——用 `monoidal` 重组、用假设 / `whisker_exchange` / 自然性引理改写、再用 `monoidal` 展平——整条链由 Lean 内核复核。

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

在**实例模式**（`weyl-topo::fusion`）下，同一批弦图在由 $F$、$R$ 符号给出的无重数辫结融合范畴中于 $\mathbb{Q}(\zeta_n)$ 上精确求值（内置 Fibonacci、Ising、semion、$\mathbb{Z}_N$、$D(\mathbb{Z}_N)$；数据在使用前先精确验证五边形与两个六边形方程）。对象可以是单对象的直和，因此 toric code 中的代数 $A = 1 \oplus e$ 就是一个解释；每条命题在找证明之前先在所有模型中检验。不覆盖：融合重数、非阿贝尔 $D(G)$ 的 $F$/$R$ 数据，以及内置的对偶（cup / cap）结构。

### $\lambda_{\mathrm{Weyl}}$ 元理论核验 <Badge type="warning" text="设计稿" />

`weyl/lean/WeylLib/Metatheory.lean` 对类型规则的模型证明了以下命题：Exact 无干扰、算符定型在每个格点尺寸上的可靠性、截断理想的代数律，以及 Pauli 字重写与项流合并下的保持性。这些模型与 Rust 规则之间没有机械化的对应。定理清单见[类型系统](./type-theory) §8.1。

## 证书检查、公理审计与缓存

无论证明来自内置策略组合还是 LLM 沙盒，**提议者的输出永远不能直接成为结论**。`Sandbox::check` 为此设置了三道硬性门控。首先是独立全文件复核：所有候选证明必须在全新的干净 Lean 4 进程中编译完整 `.lean` 文件，以排除交互式状态残留或环境污染。其次是零漏洞公理审计：系统自动附加 `#print axioms <theorem_name>` 并调用 `lean::foreign_axioms` 检查依赖集合，仅放行 Lean 标准公理（`propext`、`Classical.choice`、`Quot.sound`）以及用户显式声明的 `axiom cite(...)`。最后是严格禁用逃生门，显式禁止 `sorry` 与 `native_decide`——因为后者会将 Lean 编译器与运行时重新拉回信任基，违背 Weyl 的小可信核心原则。

结果缓存在 `.lake/weyl-proof-cache/`（可用 `WEYL_LEAN_CACHE` 改路径，`WEYL_LEAN_NO_CACHE=1` 关闭）。缓存键是生成源码、检查模式与库指纹三者的 SHA-256。指纹总是包含 `lean-toolchain`、`lakefile.toml` 与 `lake-manifest.json`，再按导入情况加入库文件：

- 源码导入具体的 `WeylLib.<Mod>` 模块时，只纳入这些模块的传递 `WeylLib` 导入闭包，即每个模块的 `.lean` 文件及其 `.olean.hash`。因此修改无关模块（例如 `WeylLib/Scaling.lean`）不会使缓存失效，修改传递依赖则会。
- 源码导入总模块 `WeylLib`，或根本不导入 `WeylLib` 模块时，对全部 `WeylLib` 文件求哈希。

`lake env` 的解析结果（`lean` 可执行文件、`LEAN_PATH` 与 `LEAN_SRC_PATH`）每个项目只算一次并复用，之后的检查直接调用 `lean`，不再启动 `lake` 重新解析清单。解析失败时回退到 `lake env lean`。Lean 非正常退出且没有任何诊断时，结果报告为错误，绝不当作目标已闭合。

`verify_batch` 把导入相同、彼此独立的生成文件放进同一个 Lean 进程。每个文件包在本批次唯一的命名空间中，形如 `WeylBatch_<pid>_<seq>_<i>`，因此不能引用同批其他文件的声明。以下两种文件单独检查：

- 使用了作用范围越过 `namespace … end` 的命令，即 `attribute`、`macro`、`syntax`、`notation` 等 mixfix 命令、`elab`、`initialize`、`export`、`unif_hint`、`set_option`、`declare_syntax_cat` 与 `register_simp_attr`。
- 文本中出现 `WeylBatch` 或 `_root_`。

只有批内每个定理都通过完整审计，批次结果才算数，否则逐个文件重检。属于兄弟命名空间的消息会被过滤，每个文件只拿到自己的诊断。

Mathlib 与 Lean 工具链版本严格锁定，CI 夜间任务全量重检所有内置定理，防止静默退化。

## 端到端示例：从 `.weyl` 到 Lean 4 认证

以下为量子双模型自发对称性破缺（SSB）边界的内置定理 `ssb_boundary`：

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

对于第一条命题 `A A = A`，`weyl-lean` 自动下沉为如下 Lean 4 定理并由策略流水线生成内核可验证证明：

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

使用 CLI 即可端到端运行全流程或查看内置定理列表（含 `modular_relations`、`ssb_boundary`、`twisted_boundary` 以及作为反例测试的 `boundary_is_the_vacuum`）：

```bash
# 列出全部内置定理
weylc theorem

# 使用组合策略验证 ssb_boundary，并将搜索轨迹写入 JSONL
weylc theorem ssb_boundary --policy portfolio --trace-dir target/lean-traces

# 验证反例测试：在第 1 步即被 Z₂ / S₃ 精确证伪，不会启动 Lean
weylc theorem boundary_is_the_vacuum
```

对于一般格点稳定子恒等式（如量子双模型的顶点-棱边对易关系 `theorem for all G, K : [A_v^K, T_l^K] = 0`），`weyl-lean` 同样沿上述四步流水线执行：先在具体非阿贝尔有限群上用 `GroupQudit<G>` 正规形做精确证伪，再由 `check_theorem` 结合 `ProofBudget`（墙钟上限与策略步数上限）驱动沙盒搜索：

```rust
pub fn check_theorem(
    project: &LeanProject,
    theorem: &Theorem,
    budget: ProofBudget,
    compare_on: Option<&[&str]>,
    policy_for: &mut dyn FnMut(&str) -> Box<dyn TacticPolicy>,
) -> Result<TheoremStatus, String>
```

当预算耗尽且未能闭合全部目标时，流水线不会静默失败，而是返回 `ClaimStatus::Unproved(report)`，并在报告中完整保留剩余 Lean 局部上下文与目标类型，供物理学家或形式化工程师无缝接手。

## 格点算符定理与 `WeylLib`

关于格点模型算符的定理由 `weylc` 自己读取（`crates/weylc/src/gauge_model.rs`），走同样的几个阶段，只是把 ribbon 元素换成矩阵：作用在构型 `E → G` 上的算符是 `Matrix (E → G) (E → G) R`，Lean 内核可以在小格点上用 `decide +kernel` 直接算出来。

| Weyl | Lean（`WeylLib.Gauge`） |
| --- | --- |
| 边 `l` 上的 `\|a⟩⟨b\|` | `Gauge.ketbra l a b` |
| `∏_{l out of v}` / `∏_{l into v}` | `Gauge.prodOut Λ v` / `Gauge.prodInto Λ v` |
| `projector onto holonomy(∂p) = 1` | `Gauge.holProj Λ p` |
| `Σ_p`、`Σ_{v ∈ ∂Λ}`、`Σ_{v ∉ ∂Λ}` | `Gauge.sumAll`、`Gauge.sumOn Λ.bdyV`、`Gauge.sumOff Λ.bdyV` |
| `Σ_{k ∈ K}` | `∑ x : G, if x ∈ K then … else 0` |

格点只是数据（`out`、`into : V → List E`，`bdy : P → List (E × Bool)`，以及边界集合）。需要它确实是一个格点的命题带一条假设：

```lean
structure Lattice.WellFormed (Λ : Lattice V E P) : Prop where
  simple : ∀ v, Λ.SimpleAt v          -- 同一顶点处没有重复列出的边
  apart  : ∀ v w, v ≠ w → Λ.Apart v w -- 每条边只有一个起点和一个终点
  closed : ∀ v p, Λ.ClosedAt v p      -- 每个面的边界路径是闭合的
```

只有命题用到时才生成这条假设。内核在它实际计算的格点上检查这条假设，每个比对文件还要求 Lean 对比对用的格点证明 `lat.WellFormed`。

下面这些关于带 $K$ 型边界的量子双模型（`examples/quantum_double_boundary.weyl`）的命题，已能从 `.weyl` 源码出发，对任意有限群、子群和良构格点得到证明；之前先在 $\mathbb{Z}_2$、$S_3$、$D_4$ 上证伪未果，并与 Lean 逐例一致：

| 命题 | 收尾所用的 Lean 引理 |
| --- | --- |
| `[A_v^K, T_l^K] = 0` | `Gauge.left_commute_diag`、`Gauge.right_commute_diag` |
| `[A_v, B_p] = 0`、`[A_v^K, B_p] = 0` | `Gauge.vertexOp_commute_holProj` |
| `[B_p, B_q] = 0` | `Gauge.holProj_commute` |
| `[A_v, A_w] = 0`、`[A_v^K, A_w^K] = 0` | `Gauge.vertexOp_commute`（`v = w` 时为 `rfl`） |
| `[B_p, T_l^K] = 0` | `Gauge.holProj_commute_diag` |
| `[T_l^K, T_m^K] = 0` | `Gauge.diag_commute_diag` |
| `A_v^g · A_v^h = A_v^{g h}` | `Gauge.vertexOp_mul` |

::: warning 局限
格点算符证明有三点局限。首先，双侧比对只在极小的格点上进行：$\mathbb{Z}_2$ 用最小的柱面，阶为 3 到 8 的群用“一个顶点、一条自环边、一个面”，更大的群会直接报告为跳过。其次，`[A_v, T_l^K] = 0` 与 `[A_v, A_w^K] = 0` 只对体内顶点 `v` 成立，而定理语句不能把自由指标限制为 `v ∉ ∂Λ`，因此断言 `all terms of H commute` 只报告为“在实例上核验”，而非一般性证明。此外，上述证明由组合策略搜索之前先尝试的预录脚本给出，但预录脚本与其他提议一样不享有特权：最终只有 Lean 内核说了算。
:::

`WeylLib` 里还有一些无法从表层语法触达的定理：

| 文件 | 内容 |
| --- | --- |
| `BoundaryDisk.lean` | `sector_character` 给出圆盘边界扇区的特征标公式 |
| `Condensation.lean` | `compression_injective` 与 `channel_dimension` 分别处理端点算符的压缩和凝聚通道空间的维数 |
| `DoubleFusion.lean` | `decomposition` 将量子双的有限维表示分解为简单子表示的直和 |
| `Twisted.lean` | 对任意阿贝尔子群 $H$ 与 2-上闭链 $\mu$，扭曲边界元满足四条边界条件（`twisted_boundary`，可作为内置定理调用） |
| `DoubleCoset.lean` | `Sectors.card_sectors`：$\lvert K\backslash G/K\rvert \cdot \lvert K\rvert^2$ 等于满足 $a v b^{-1} = v$ 的三元组 $(a, b, v)$ 的个数（Burnside） |
| `Duality.lean` | 对任意有限群，$D(G)$ 任意子的闭合带状算符对内部指标取迹后的产生/探测对偶：$P^a = \tfrac{\dim a}{\lvert G\rvert} S[M^a]$、$S[M^a] = \sum_b S_{ba} M^b$、$M^a = \lvert G\rvert \sum_b \overline{S_{ab}}\, P^b / \dim b$ |

`Duality.lean` 先用抽象接口 `DoubleCharacters` 证明取迹后的对偶关系，其中列正交性是接口条件之一。`CentralizerCharacters.toDouble` 再从行正交归一的中心化子特征标表推出列正交性，构造出满足该接口的特征标族。式 (68) 印出的第一种逆关系右端 $\lvert G\rvert \sum_b \overline{S_{ab}}\, S[M^b]$ 等于 $\lvert G\rvert\,M^a$，多了因子 $\lvert G\rvert$，因此这种写法只对平凡群成立。

::: tip 与误差格的边界
`weyl-lean` 仅接受 `Exact` 层的精确代数命题（任何含 `Trunc` 或 `Epi` 标签的表达式在进入 `theorem` 时即被类型检查器拒绝）。有限群实例通过第 1 步也绝不会把“在 $\{S_3, D_4, Q_8, A_4\}$ 上成立”晋升为全称定理——唯有通过第 4 步 Lean 内核审计的证明才具有全称效力。
:::
