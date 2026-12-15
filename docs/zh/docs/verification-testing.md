---
title: 形式验证、性质测试与回归基准
description: Weyl 的五层验证金字塔、代数正规形性质测试、跨后端差分测试、误差格可靠性检验、变异测试、Lean 4 证书与 Criterion 性能回归基准。
group: 编程语言与形式化
subgroup: 验证与测试
order: 15
---

Weyl 的可信计算基（TCB）围绕“**小可信核心 + 独立裁判 + 确定性重放**”构建。由于物理推导同时跨越符号代数、多精度数值微扰与全称定理证明，单一测试手段无法覆盖所有缺陷类型。Weyl 将验证组织为由快到慢、由代数到物理的**五层验证金字塔**，并在其上叠加变异测试、确定性重放与性能回归门控。

## 五层验证金字塔

前三层在每次 Pull Request 上自动执行，提供分钟级反馈；后两层在夜间 CI 与发版前运行，对大规模物理问题执行端到端闭环检验：

| 层级 | 验证目标 | 核心工具与驱动 | 执行频率 |
| :--- | :--- | :--- | :--- |
| **L1 单元与性质** | 代数公理、$\mathbb{F}_p$ 算术、CRT/有理重建、误差格公理与传播规则 | `proptest`、$\le 6$ 比特稠密矩阵对照 | 每个 PR |
| **L2 前端与类型** | 解析器模糊测试、诊断快照、每条 T-规则的正反例、类型器稠密矩阵差分 | `cargo-fuzz`、`insta`、$\le 10$ 比特随机程序 | 每个 PR |
| **L3 差分内核** | `weyl-cas` 归并排序 vs 朴素哈希表；溢写 vs 纯内存；$1/4/64$ 线程字节一致 | 自研差分测试驱动 | 每个 PR（小规模） |
| **L4 物理金标准** | Stage A 自由费米子 14 阶零容差比对；pCUT 低阶文献系数；$D(\mathbb{Z}_2)$ 模数据 | 规范化文本金标准 + SHA-256 哈希 | 夜间 |
| **L5 裁判与定理闭环** | Stage B 双双精度 ED 残差斜率与 QuSpin `user_basis` 交叉复核；`weylc run` 端到端；Lean 4 全量定理复核 | `weyl-oracle`、`weyl-lean` | 夜间 / 发版 |

## 静态类型检查与前端测试（L2）

前端与类型系统测试在具体用例上检验 $\lambda_{\mathrm{Weyl}}$ 的规则行为与诊断输出（注意：静态类型检查按设计不完备，且测试不能替代形式可靠性证明，见 [类型系统](./type-theory) §8）。在规则覆盖方面，`weyl-types` 中的每一条类型规则（`T-Ham`、`T-Bdy`、`T-Pcut`、`T-Braid`、`T-Solve` 等）至少配有一个应拒程序——例如反厄米乘积触发 `E0301`、不对易 $H_0$ 触发 `E0413`、将外推值传入等式触发 `E0330`——其诊断文本与 JSON 推理链由 `insta` 快照锁定。与此同时，测试套件还对类型检查器自身实施稠密矩阵差分裁判：随机生成不超过 10 个量子比特（以及非阿贝尔群 $G \in \{S_3, D_4, Q_8\}$）的短程序并展开为稠密矩阵，逐条核对类型检查器声称的厄米性、对易性、任意子荷与守恒量 $\mathrm{Cons}(H)$。三个 `cargo-fuzz` 目标分别向词法器（`lexer_spans`：词元首尾相接、恰好覆盖输入）、解析器（`parse_lossless`：语法树还原源码）和精化器（`elaborate_no_panic`）输入任意数据。

```rust
#[test]
fn type_checker_soundness_vs_dense_matrix_oracle() {
    for seed in 0..256u64 {
        let prog = random_local_hamiltonian(/*n_qubits=*/ 8, seed);
        let typed = weyl_types::check_program(&prog).expect("well-typed random model");
        let h_mat = expand_to_dense_matrix(&prog.hamiltonian);
        // 静态声称 Herm => 稠密矩阵精确满足 H == H†
        if typed.herm == Herm::Herm {
            assert_eq!(h_mat, h_mat.conjugate_transpose());
        }
        // 静态推导的守恒量 Cons(H) => 与 H 的矩阵对易子恒为零
        for stab in typed.conserved_stabilizers() {
            let s_mat = expand_to_dense_matrix(stab);
            assert!(is_zero_matrix(&(h_mat.mul(&s_mat) - s_mat.mul(&h_mat))));
        }
    }
}
```

## 代数正规形的性质测试（L1）

在 `weyl-canonical` 与 `weyl-num` 中，所有核心代数定律均通过 `proptest` 生成数千组随机算符字与系数向量进行自动化检验：

```rust
proptest! {
    #[test]
    fn graded_algebra_axioms(a in arb_pauli_word(6), b in arb_pauli_word(6), c in arb_pauli_word(6)) {
        // 1. 结合律: (a * b) * c == a * (b * c)（含 Z_4 整体相位）
        prop_assert_eq!(mul_word(&mul_word(&a, &b), &c), mul_word(&a, &mul_word(&b, &c)));
        // 2. 伴随对合性: (a * b)† == b† * a†
        prop_assert_eq!(adjoint(&mul_word(&a, &b)), mul_word(&adjoint(&b), &adjoint(&a)));
        // 3. 对易性与辛积一致，并与 2^6 × 2^6 稠密矩阵乘法逐元相等
        prop_assert_eq!(to_dense(&mul_word(&a, &b)), dense_matmul(&to_dense(&a), &to_dense(&b)));
    }
}
```

对于线性组合上的李括号 $[a, b] = ab - ba$，测试进一步验证分配律与 **Jacobi 恒等式**：

$$[a, [b, c]] + [b, [c, a]] + [c, [a, b]] = 0$$

在 `weyl-num` 中，性质测试覆盖 63 位素数域 $\mathbb{F}_p$ 的域公理、多素数 CRT 中心代表恢复以及满足 $M > 2ND$ 时的 Wang 有理重建唯一性。

## 跨后端差分测试（L3–L5）

Weyl 要求输出与实现路径和并发度无关，因此差分测试在 L3 至 L5 三个层面上独立交叉验证。在项流内核层面（L3），`weyl-cas` 维护一个朴素哈希表参考实现 `normalize_naive`，差分驱动对同一随机项流分别运行 `normalize_naive`、大内存纯 RAM 归并、极小 `MemBudget` 触发的多路 NVMe 溢写，以及 $1 / 4 / 64$ 线程并行归并，断言各路输出字节流完全一致。在解析金标准层面（L4），针对二维环面码 Stage A（边界横向场），自由费米子精确解给出单粒子色散 $\omega(k) = 2\sqrt{1 + x^2 - 2x\cos k}$ 与基态能 $e_0 = -\frac{1}{2\pi}\int_0^{2\pi}\sqrt{1 + x^2 - 2x\cos k}\,dk$，pCUT 展开至 14 阶的所有有理系数 $t_\delta$ 与 $e_0$ 均与解析展开逐项精确比对，**容差为零**。

对于不可解析求解的 Stage B 多参数微扰，L5 启用双双精度 ED 数值裁判：独立于 pCUT 稳定子映射的 `weyl-oracle` 直接从 HIR 原始微观哈密顿量构造 `double-double`（约 106 位有效尾数）Lanczos 矩阵向量乘，沿射线 $(x, \kappa_1, \kappa_2) = t(\alpha, \beta_1, \beta_2)$ 按 [ED 残差协议](./exact-diagonalization) 检验余项，目标斜率为 $n+1$。信号不足或绕圈阶过低时返回 `Inconclusive`。

以下是 L3 项流差分驱动与 L5 裁判诊断遥测的典型结构：

```rust
#[test]
fn differential_sort_merge_vs_naive_spill_and_threads() {
    let raw = generate_random_terms(50_000, /*n_primes=*/ 4, /*seed=*/ 0x5745_594c);
    let expected = normalize_naive(&raw);

    // 1. 纯内存归并（1 线程与 8 线程）
    let ram_1t = normalize_with(&raw, MemBudget { max_bytes: 256 << 20 }, None, 1);
    let ram_8t = normalize_with(&raw, MemBudget { max_bytes: 256 << 20 }, None, 8);
    // 2. 极小内存预算（64 KiB）强制多路 NVMe 溢写 + 败者树归并
    let spilled = normalize_with(&raw, MemBudget { max_bytes: 64 << 10 }, Some(tmp_dir()), 4);

    assert_eq!(ram_1t.as_wire_bytes(), expected.as_wire_bytes());
    assert_eq!(ram_8t.as_wire_bytes(), expected.as_wire_bytes());
    assert_eq!(spilled.as_wire_bytes(), expected.as_wire_bytes());
}
```

当 L5 数值裁判检测到某阶异常时，会输出带确定性 `hints` 的结构化遥测 JSON（`hints` 完全由确定性规则生成，如首次出现的团簇长度或首次启用的 $T_n$，不由 LLM 生成）：

```json
{
  "schema": "weyl.telemetry",
  "run_id": "r-000173",
  "node": "cluster.eval",
  "status": "oracle_failed",
  "ir": { "layer": "KIR", "terms_peak": 48211033, "bytes_peak": 21474836480, "spill_bytes": 0 },
  "oracle": {
    "kind": "ed",
    "verdict": "fail",
    "observable": "gap",
    "residual_slope": 8.9,
    "expected_slope": 13.0,
    "precision": "double-double",
    "size_L": 16,
    "first_bad_order": 9
  },
  "hints": ["terms at order 8 involve clusters of length 9 for the first time"]
}
```

## 误差格可靠性检验

误差格 $\mathbb{E} = \mathcal{I} \times \mathcal{P}_{\mathrm{fin}}(\mathrm{Src})$ 的静态与运行时传播同样受专项性质测试约束。测试首先验证偏序 $\sqsubseteq$ 满足自反性、反对称性与传递性，且加法 $\oplus$ 与赋值参数化乘法 $\circledast$ 对 $\sqsubseteq$ 严格单调；同时检验多项式理想合并后的 Dickson 基始终保持极小生成元反链，不含冗余单项式。更为关键的是禁止静默降级：无论经过 ED 裁判通过、Padé 外推收敛还是 E-Graph 重写，任何路径都绝不能将 `Trunc` 或 `Epi` 静默降级为 `Exact`；只要表达式携带非空认知集合 $E$，任何精确等式断言 `claim a = b` 都必须静态失败并报 `E0330`。

```rust
proptest! {
    #[test]
    fn error_lattice_no_silent_downgrade(e1 in arb_err(), e2 in arb_err(), v1 in 0u32..4, v2 in 0u32..4) {
        let sum = add_err(&e1, &e2);
        let prod = mul_err(&e1, v1, &e2, v2);
        // 认知来源集合在任何代数运算下只增不减
        prop_assert!(e1.epi.is_subset(&sum.epi) && e2.epi.is_subset(&sum.epi));
        prop_assert!(e1.epi.is_subset(&prod.epi) && e2.epi.is_subset(&prod.epi));
        // 若任一输入非 Exact，输出绝不可退化为 Exact
        if !e1.is_exact() || !e2.is_exact() {
            prop_assert!(!sum.is_exact());
        }
    }
}
```

## 变异测试：验证裁判不是摆设

为防止测试集“永远通过”的假象，`weyl/crates/weylc/tests/mutations.rs` 实现了受控故障注入（Mutation Testing），向内核注入四类已知物理/代数错误并确认 L4/L5 裁判能精确捕获并定位：

| 注入变异 | 物理/代数破坏 | 预期拦截层 | 诊断验证要求 |
| :--- | :--- | :--- | :--- |
| 翻转单个 pCUT 系数 $C(m)$ 的符号 | 破坏第 $k$ 阶有效哈密顿量 | L4 / L5 | `oracle_failed` 且 `first_bad_order == k` |
| 丢弃特定长度 $\ell$ 的连通团簇 | 破坏第 $\ell - 1$ 阶团簇可加性 | L4 / L5 | `first_bad_order` 对应首次出现长度 $\ell$ 的阶 |
| 篡改 Pauli $3 \times 3$ 相位表一项 | 破坏局部对易与伴随相位 | L1 / L4 | 单元矩阵对照与自由费米子均失败 |
| 稳定子坐标变换遗漏一个生成元 | 破坏扇区能量函数 $Q(s, \ell)$ | L4 / L5 | ED 残差斜率偏离预期阶数 $r$ |

::: tip 调度器等价性与确定性重放
同一派生任务分别在“无 LLM 启发式调度器”、“随机调度器”和“LLM MCP 调度器”下运行，三者最终产出的符号结果必须**逐字节完全一致**。此外，每次夜间运行都会保存追加式动作日志，并执行 `weylc replay <log>` 校验重放哈希一致；所有 Lean 4 定理也会在夜间用锁定版 Mathlib 重新核验全部证书。
:::

## 持续集成与夜间任务

构建工作流根据文件路径选择发生变动的 Cargo 包，启用全部特性运行这些包的测试。`lean/` 下的改动也会选中 `weyl-lean`，并触发 WeylLib 构建。

夜间任务覆盖工作区物理测试、Lean 库复核和解析器模糊测试。`weylc evolve` 分别对符号重写、Laporta 消元和 MPO 收缩进行离线搜索，记录各候选方案的耗时并比较最终输出。夜间任务还会重放环面码边界模型的 MCP 日志并导出[验证结果](./llm-pass)。
