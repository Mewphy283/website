---
title: 量子自举与 IBP 约化
description: 把量子力学与矩阵模型自举写成精确的仿射 SDP 并数值求解；在记录下来的有理运动学点上做费曼积分 IBP 约化（Laporta 方程组、精确稀疏消元、主元计划搜索）。
group: 高能物理与场论
subgroup: 自举与散射振幅
order: 10
status: draft
---

量子自举和分部积分（IBP）约化都把物理问题化为有理数上的线性代数。自举给出的界是一个仿射半正定规划：矩阵是精确的，最优值却要数值求得。IBP 约化是一个精确的稀疏线性方程组，解出来后每个积分都表示为少数主积分的组合。`weylc` 用误差标签区分两者：SDP 的解永远不是 `Exact`，IBP 约化是。

## 量子自举

### 矩矩阵正定性

对厄米的 $H$、态 $|\psi\rangle$ 和算符 $\mathcal{O}_1, \dots, \mathcal{O}_K$，矩矩阵半正定：

$$\mathcal{M}_{ij} = \langle \psi | \mathcal{O}_i^\dagger \mathcal{O}_j | \psi \rangle \succeq 0.$$

若 $H|\psi\rangle = E|\psi\rangle$，还有

$$\langle [H, \mathcal{O}] \rangle = 0, \qquad \langle H \mathcal{O} \rangle = E \langle \mathcal{O} \rangle.$$

对非谐振子 $H = p^2 + x^2 + g x^4$（$[x, p] = i$），取 $\mathcal{O} = x^s p$ 得到递推

$$4 t E \langle x^{t-1} \rangle + t(t-1)(t-2) \langle x^{t-3} \rangle - 4(t+1) \langle x^{t+1} \rangle - 4 g (t+2) \langle x^{t+3} \rangle = 0,$$

再加上宇称与 $\langle 1 \rangle = 1$，每个偶数阶矩都是 $(E, \langle x^2 \rangle)$ 的多项式。对势为 $W(M)$ 的大 $N$ 厄米矩阵模型，单迹矩满足圈方程

$$\left\langle \operatorname{Tr}\!\left(W'(M) M^n\right) \right\rangle = \sum_{k=0}^{n-1} \left\langle \operatorname{Tr} M^k \right\rangle \left\langle \operatorname{Tr} M^{n-1-k} \right\rangle \qquad (N \to \infty).$$

只留下有限个未知量后，$\mathcal{M} \succeq 0$ 就是关于它们的 SDP。

### 在 Weyl 中

表层语言有这类态集合的承载类型：`moment_cone of H in sector S` 的类型是 `Ty::States`，记录其中的态在扇区 `S` 中对 `H` 定态；`H` 不是厄米的或 `S` 不是已声明的扇区时会被拒绝。

```weyl
define K ≔ moment_cone of H in sector S
```

<Badge type="warning" text="设计稿" /> 由这一声明自动生成矩矩阵没有实现。SDP 以 JSON 形式的 `SdpProblem` 给出：具名 `variables`、`sense`（`minimize` 或 `maximize`）、仿射 `objective`，以及若干 `blocks`，每块有 `dimension` 和上三角 `entries`，元素值是系数为精确有理数的仿射表达式。`weylc sdp` 把它导出为数值内核，并可用Clarabel或 CSDP 求解（[SDP 求解](./interop-ecosystem#sdp-求解-weylc-sdp)）。解中的每个数都是浮点估计，带着问题本身的误差标签；把其中的值引入程序时，要以外部来源（如 `Epi{sdpb}`）声明。

## IBP 约化

### 恒等式与主积分

分母为 $D_1, \dots, D_m$ 的 $L$ 圈积分族以整数幂次 $\mathbf{a}$ 标记：

$$I(a_1, \dots, a_m) = \int \prod_{j=1}^L d^d k_j \, \frac{1}{D_1^{a_1} \cdots D_m^{a_m}}.$$

维数正规化下全导数的积分为零，因此每个圈动量 $k_i$ 与每个动量 $v$ 给出

$$\int \prod_{j=1}^L d^d k_j \, \frac{\partial}{\partial k_i^\mu} \left( \frac{v^\mu}{D_1^{a_1} \cdots D_m^{a_m}} \right) = 0,$$

即幂次移位后的积分之间的一个线性关系。Laporta 算法对大量种子 $\mathbf{a}$ 写出这些关系并消元，使每个积分都成为有限个主积分的组合：

$$I(\mathbf{a}) = \sum_{\alpha} c_\alpha \, I_\alpha.$$

### `weylc ibp`

`weyl-tir` 在单个有理点上工作：$d$ 与所有运动学不变量都是输入中记录的有理数，系数 $c_\alpha$ 也因此是有理数。输入可以是显式关系（`integrals` 与稀疏 `relations`），也可以是 `IbpFamily`，由 `weylc` 生成 Laporta 方程组：

| 字段 | 含义 |
| --- | --- |
| `point` | $d$ 及其他记录的取值 |
| `loops`、`externals` | 动量名；外动量线性无关 |
| `kinematics` | 每对外动量（含自身平方）的 $(p, q, p \cdot q)$ |
| `propagators` | $D = q^2 + \text{mass\_term}$，$q$ 为动量的整系数组合；每个含圈动量的标量积对应一个，不在扇区内的充当不可约分子 |
| `sectors` | 顶层扇区；种子取自它们及其全部子扇区 |
| `max_dots`、`max_numerators` | 种子的额外分母幂次与分子总幂次 |

无标度扇区的积分（由 Symanzik 多项式上的 Lee 判据确定）为零，直接丢弃。生成的积分按复杂度从高到低排列，因此默认消元把最简单的积分留作主积分。

可以用 `pivot_order` 列出积分的消元顺序，也可以设置 `pivot_weights`，此时 `pivot_order` 留空。`incidence` 按包含该积分的各行长度之和计分，`complexity` 按指数绝对值之和扣分。分数越低，列优先级越高。

启用 `mlir` 特性后，可在 `laporta10.json` 上离线搜索权重，再将选出的计划交给 `ibp`。`evolve` 将计划写入指定文件，耗时与候选方案的比较结果输出到终端。

```sh
weylc evolve examples/laporta10.json -o laporta.plan.json
weylc ibp examples/laporta10.json --plan laporta.plan.json -o reduction.json
```

消元（`weyl_num::linear`）在 $\mathbb{Q}$ 上精确进行。主元计划规定列优先级、主元是否按最小填充选取（`minimum_fill`），以及算术运算数、非零元数与系数位数的上限。结果包括主积分列表、消元统计，以及从主积分值到全部积分的 `TirKernel::AffineMap`，标注为 `Exact`：

```console
$ weylc ibp examples/tadpole_ibp.json -o reduction.json --kernels kernels.json \
    --search examples/tadpole_ibp_search.json
reduced 4 integrals to 1 masters: I1
```

`--plan` 给出单个计划；`--search` 在总运算预算内实测至多 32 个计划，按 `operations`、`fill` 或 `coefficient_bits` 取最优。选中的计划写在输出旁边，即 `reduction.json.plan.json`。内核文件和其他内核一样交给 `weylc compile --tir-json`（[MLIR 下沉](./mlir)）。

<Badge type="warning" text="设计稿" /> 把系数作为 $d$ 与不变量的有理函数求出（多点采样再重建）没有实现，基于 syzygy 的种子也没有。

### 调度

在 IBP 输入上打开的 `weylc mcp` 会话提供 `ibp.reduce` 与 `ibp.optimize`，其后可接 `aot.optimize`（[LLM Pass](./llm-pass)）。调度器选择主元顺序与上限；关系、取值点和约化后的系数都不能经任何工具触及。
