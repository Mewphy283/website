---
title: 范畴组合子与任意子凝聚
description: Weyl 中的模张量范畴、Drinfeld 中心、Lagrangian 代数，以及高层范畴组合子（`gauge`、`condense`、`dual`、`stack`、`couple`）的类型检查与微观展开。
group: 凝聚态物理
subgroup: 拓扑物态
order: 5
---

在 2+1 维拓扑有序物态中，微观格点哈密顿量——无论是 $\mathbb{Z}_2$ Toric Code 的星算符与格面算符，还是 Kitaev 量子双模型 $D(G)$——在低能下都编码了一个**幺正模张量范畴（UMTC）** $\mathcal{C}$。如果每次建模都手写微观局域项并人工维护任意子融合规则、编织相位与边界凝聚类型，不仅容易出错，也会掩盖模型之间的对偶与规范化结构。

Weyl 通过一组作用于模型与拓扑序的**范畴组合子**（`gauge`、`condense`、`dual`、`stack`、`couple`）打通宏观范畴层与微观格点层。每个组合子都有确定的微观展开规则，类型系统会在展开后独立复核宏观类型与微观正规形的一致性。

## `weyl-topo` 中的模张量范畴与 Drinfeld 中心

在 `weyl-topo` 中，一个 2+1 维玻色拓扑序由模数据 $(\mathcal{I}, N_{ab}^c, F, R, S, T)$ 表示，其中 $\mathcal{I}$ 是单任意子标签的有限集，$N_{ab}^c \in \mathbb{N}$ 为融合环中的重数系数：

$$a \times b = \bigoplus_{c \in \mathcal{I}} N_{ab}^c \, c, \qquad d_a d_b = \sum_{c \in \mathcal{I}} N_{ab}^c d_c, \qquad \mathcal{D} = \sqrt{\sum_{a \in \mathcal{I}} d_a^2},$$

模矩阵 $S, T$ 满足幺正性、$T_{ab} = \theta_a \delta_{ab}$ 以及模关系 $(ST)^3 = \Theta S^2$（对非手征量子双，$\Theta = \mathcal{D}^{-1}\sum_a d_a^2 \theta_a = 1$）。

### 预度量群与非阿贝尔量子双的分层表示

当精确群论公式存在时，`weyl-topo` 按代数结构特化内部表示，避免对一般 $F/R$ 符号做不必要的五边形/六边形求解：

| 类别 | Weyl 内部表示 | 任意子标签 | 量子维数 $d_a$ | 精确算术域 |
| --- | --- | --- | --- | --- |
| 阿贝尔 $D(G)$ | 预度量群 $(A, \theta)$，$A = G \times \hat{G}$ | $(g, \chi) \in G \times \hat{G}$ | $1$ | $\mathbb{Q}(\zeta_{\exp(G)})$ |
| 非阿贝尔 $D(G) \simeq \mathcal{Z}(\mathrm{Vec}_G)$ | 共轭类与中心化子不可约表示 | $([C], \pi \in \mathrm{Irr}(Z_G(r_C)))$ | $\|C\| \cdot \dim \pi$ | $\mathbb{Q}(\zeta_{\exp(G)})$ |
| 扭曲 $D^\omega(G) \simeq \mathcal{Z}(\mathrm{Vec}_G^\omega)$ | 3-上闭链 $\omega \in H^3(G, U(1))$ | 中心化子投影不可约表示 | $\|C\| \cdot \dim \pi_\omega$ | $\mathbb{Q}(\zeta_n)$ |
| 一般 UMTC | 显式 $(N_{ab}^c, F_d^{abc}, R_c^{ab})$ | 有限指标集 $\mathcal{I}$ | Perron–Frobenius 本征值 | 数域 / 分圆域 |

对阿贝尔量子双 $D(G)$，拓扑自旋与互编织相位直接由有限群 $G$ 及其特征标群 $\hat{G}$ 自动生成：

$$\theta(g, \chi) = \chi(g), \qquad M\big((g_1, \chi_1), (g_2, \chi_2)\big) = \frac{\theta(g_1 g_2, \chi_1 \chi_2)}{\theta(g_1, \chi_1)\theta(g_2, \chi_2)} = \chi_1(g_2)\chi_2(g_1).$$

对非阿贝尔有限群 $G$（如 $S_3$），Drinfeld 中心 $\mathcal{Z}(\mathrm{Vec}_G)$ 的单任意子由共轭类 $C \subset G$（取代表元 $r_C$）及中心化子 $Z_G(r_C)$ 的不可约表示 $\pi$ 共同标记。模矩阵 $S, T$ 在分圆域 $\mathbb{Q}(\zeta_{\exp(G)})$ 上精确计算：

$$T_{(C,\pi),(C',\pi')} = \delta_{C,C'}\delta_{\pi,\pi'} \frac{\chi_\pi(r_C)}{\dim \pi}, \qquad S_{(C,\pi),(C',\pi')} = \frac{1}{|G|} \sum_{\substack{g \in C,\, h \in C' \\ gh = hg}} \overline{\chi_\pi(x_g^{-1} h x_g)} \, \overline{\chi_{\pi'}(x_h^{-1} g x_h)},$$

其中 $x_g r_C x_g^{-1} = g$。以 $D(S_3)$ 为例，$|S_3| = 6$ 给出 8 种任意子（按 Beigi–Shor–Whalen 记号为 $A, B, C, D, E, F, G, H$），量子维数为 $\{1, 1, 2, 3, 3, 2, 2, 2\}$，总量子维数 $\mathcal{D} = \sqrt{1+1+4+9+9+4+4+4} = 6 = |S_3|$。

## 有限蜂窝弦网模型

`examples/fibonacci_string_net.weyl` 直接由经过五边形校验的 Fibonacci 融合数据展开 Levin–Wen 哈密顿量：

```weyl
given  𝒞 : fusion category Fibonacci
given  Λ : honeycomb lattice on a torus (circumference 2, height 2)
given  q : StringNet<𝒞> on edges(Λ)
define H ≔ LevinWen(𝒞, Λ)

claim  H : Hermitian
claim  all terms of H commute
claim  dim ground space of H = 4
```

`weylc run examples/fibonacci_string_net.weyl` 对每次圈插入做六个 $F$ 符号缩并，并在六边形的六个顶点附上融合投影子 $Q_v$，构造 $B_p = \sum_s d_s B_p^s / \sum_s d_s d_{\bar s}$（其中圈值 $d_s = 1 / F^{s\bar s s}_s[1,1]$ 由 $F$ 符号直接推出）。编译器在每个固定外腿扇区内逐块验证幂等性与厄米性，在相邻两六边形的 19 边并集上验证对易性，并在环面上由 $\operatorname{tr}(\prod_v Q_v \prod_p B_p)$ 精确算出基态简并度。Fibonacci 示例在 175 个允许环面构型上给出 $\mathrm{GSD} = 4$，相邻两六边形的 19 边区域包含 7,985 个允许构型。

全部系数严格停留在 $\mathbb{Q}(\zeta_{10})$ 内，无需扩域。在代码使用的非幺正 Fibonacci 顶点规范下，构型相关的对角度规为 $\eta_I = \phi^{\lfloor N_{\tau\tau\tau}(I)/2\rfloor}$；由于任意固定外腿扇区内 $N_{\tau\tau\tau}$ 的奇偶性守恒，去掉公共平方根因子后仍保持内积关系。编译器通过 `MatrixUnitOp::config_metric_defect` 逐项验证 $\eta_I (B_p)_{IJ} = \overline{(B_p)_{JI}} \eta_J$（失败时报告具体矩阵元），同时保留 `is_metric_hermitian` 用于边因子化度规。

该流程同样支持带定向（可非自对偶）标签的 `fusion category Vec(ℤ₂)` 与 `Vec(ℤ₃)`，并支持通过 $F$ 符号覆写表达扭曲理论（如双半子与 $\mathbb{Z}_3^\omega$）。当前显式扇区预算支持最多 3 个单对象，环面计算上限为 24 条边及 200 万未约束构型；`Vec(ℤ₂)` 的格面与顶点算符已与对偶晶格上的量子双算符逐项对拍。

`examples/fibonacci_string_net_invalid.weyl` 修改了一个 $F$ 符号，`weylc check` 会在展开哈密顿量之前以 **E0370** 拒绝并指出违背五边形方程的通道；若声明了错误的基态简并度，则会以 **E0340** 报错。

## 群上同调 $H^3 / H^4$、扭曲量子双 $D^\omega(G)$ 与 SPT 模型

`weyl-topo` 在 bar 分解上使用任意精度 `BigInt` Smith 标准形，并结合循环群与有限阿贝尔直积的显式生成元公式，精确计算有限群上同调 $H^n(G, U(1))$（包括 $H^3$ 与 $H^4$）。给定任意 3-上闭链 $\omega \in H^3(G, U(1))$：

- **扭曲量子双 $D^\omega(G)$**：通过斜积 $\tau_g \omega$ 构造中心化子 $Z_G(g)$ 上的 2-上闭链，借助中心扩张 $\tilde{Z}_G(g)$ 精确计算投影不可约特征标，并在 $\mathbb{Q}(\zeta_N)$ 内验证扭曲模矩阵 $S, T$ 与 Verlinde 融合环（包括 $T = \{1, 1, i, -i\}$ 的双半子 $D^\omega(\mathbb{Z}_2)$ 以及 $H^3(S_3, U(1)) \cong \mathbb{Z}_6$ 的全部 6 个 $D^\omega(S_3)$ 类）。其微观格点哈密顿量直接将 $\mathrm{Vec}_G^\omega$ 送入蜂窝弦网展开器生成。
- **群上同调 SPT 与反常边界对称**：`SPT(G, ω)` 在闭合四面体球面上构造对易厄米不动点投影子（$\mathrm{GSD} = 1$）与在位体对称 $U_g$（精确校验 $[U_g, H] = 0$ 与 $U_g U_h = U_{gh}$）；`EdgeSymmetry(ω, n)` 直接由 $\omega$ 推导 1 维非在位边界对称 $U_g|h\rangle = \prod_i \omega(g, h_i, h_i^{-1} h_{i+1}) |gh\rangle$（在 $G = \mathbb{Z}_2$ 非平凡类上即 CZX 边界作用）。
- **上同调等价与边界阻碍**：`claim ω ~ ω'` 校验上同调类等价（不等价时报 **E0350**）；有能隙边界校验 $\omega|_K = d\psi$（如 `examples/double_semion_invalid_boundary.weyl` 中双半子上的 $K = \mathbb{Z}_2$ 受阻并报 **E0372**）。

```weyl
-- examples/double_semion_czx.weyl
ω ≔ generator 1 of H³(ℤ₂, U(1))
𝒞 ≔ D^ω(ℤ₂)
define K ≔ {1}
define H_dw  ≔ LevinWen(Vec_ℤ₂^ω, Λ)
define H_spt ≔ SPT(ℤ₂, ω)
define U_edge ≔ EdgeSymmetry(ω, 4)
define ψ ≔ trivialization of ω on K

claim boundary K admissible for D^ω(ℤ₂)
claim ∂Λ condenses (K, ψ)
claim dim ground space of H_dw = 4
claim dim ground space of H_spt = 1
```

## Weyl 中的范畴组合子

Weyl 提供五个正交的高层组合子，同时作用于哈密顿量模型与拓扑序类型（由 `weyl-types` 与 `weyl-topo` 协同检查）：

| 组合子写法 | 物理含义 | 微观展开结果 | 编译期前提检查 |
| --- | --- | --- | --- |
| `stack(M₁, M₂)` / `M₁ ⊠ M₂` | 无耦合叠放（Deligne 张量积） | $\mathcal{H}_1 \otimes \mathcal{H}_2$，$H_1 + H_2$ | 共用同一格点 $\Lambda$ |
| `couple M₁, M₂ by V` | 引入层间耦合 | $H_1 + H_2 + V$ | $V$ 厄米且局域；对称性收缩为 $\mathrm{Stab}(V)$ |
| `gauge G in M` | 规范化在位 0-形式对称性 $G$ | 边规范自由度 + Gauss 律 + 磁通项 | $G$ 在位、精确且无反常（$\omega = 1$） |
| `condense 𝒜 in 𝒞` | 任意子凝聚 $\mathcal{C} \to \mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}$ | 退禁闭商范畴 | $\mathcal{A}$ 为可凝聚玻色代数 |
| `dual of M under D` | 键代数同构（如 KW、$e \leftrightarrow m$） | 按同构逐项映射正规形 | $M$ 的每一项都在 $\mathrm{dom}(D)$ 内 |

`dual of … under D` 有两条类型规则。操作数是含体项的模型时（如环面上的 `dual of TC under EM(Λ)`）使用 **Dual**：结果仍是 `Model`，其拓扑序与固定点由 $D$ 映射。操作数是 $D$ 键代数中的一般元素时（如 `KW(∂Λ)` 下的边界链 `R + x S`）使用 **Dual-Op**：结果是对偶后的 `Op`，不声称固定点拓扑序，也不登记为模型。两条规则都要求每一项落在 $\mathrm{dom}(D)$ 内，展开式也都按定理 6 与规则结论复核。`dual of (R + x S) under KW(∂Λ) = S + x R` 这类自对偶命题是 Exact 层的等式，由 ClaimEq 判定。

除内置的 `KW(∂Λ)` 与 `EM(Λ)` 外，可以列出生成元及其像来声明对偶 $\mathrm{Duality}(\mathfrak{B} \to \mathfrak{B}')$：

```weyl
define P_i ≔ σᶻ_{d_i} σᶻ_{h_i} σᶻ_{d_{i+1}}  for i ∈ cells(∂Λ)
define K   ≔ duality P_i ↦ σˣ_{d_{i+1}}, σˣ_{d_i} ↦ P_i  for i ∈ cells(∂Λ)
define Hd  ≔ dual of (Σ_i P_i + x Σ_i σˣ_{d_i}) under K
claim  Hd = Σ_i σˣ_{d_i} + x Σ_i P_i
```

每个生成元和像都是单个 Pauli 串，$\mathfrak{B}$ 由生成元在指标域上的全部平移生成。精化器检查 `K` 是同构：保持厄米性，像不能是恒等算符；任意两个生成元在任意相对平移下的对易或反对易关系须与像一致；局域乘法关系（平移窗口上的 $\mathbb{F}_2$ 核）须相同且相位相等。任一条不满足就报错并指出具体的生成元对，例如 `P_i ↦ σˣ_{d_i}` 会报告 `P_i` 与 `σˣ_{d_{i-1}}` 对易而它们的像反对易。用户声明的对偶不声明它对拓扑序的作用，所以 `dual of … under K` 一律按 **Dual-Op** 得出结论；操作数的每一项须在平移意义下匹配某个生成元。

### 示例：不手写星与格面的 $\mathbb{Z}_2$ Toric Code 构造

在 `examples/toric_gauge_combinators.weyl` 中，带粗糙与光滑边界项的 $\mathbb{Z}_2$ Toric Code 柱面只需六行即可构造，并且由内核按正规形证明它与逐项手写的微观哈密顿量严格相等：

```weyl
model  ℤ₂ gauge theory with a boundary between its two condensates

given  Λ    : square lattice on a cylinder (circumference L, height W)
given  ∂Λ   : boundary of Λ at y = 0 with dangling edges d_i
given  ∂top : smooth termination of Λ at y = W
given  J    : positive integer
given  x, κ₁, κ₂ : small parameter

define bulk ≔ gauge ℤ₂ in (J · paramagnet on vertices(Λ)) with flux energy J
define R    ≔ boundary terms of bulk at ∂Λ condensing {1, e}
define S    ≔ boundary terms of bulk at ∂Λ condensing {1, m}

define H₀ ≔ bulk − R
define H  ≔ H₀ − x S − κ₁ Σ_i σᶻ_{d_i} − κ₂ Σ_i σᶻ_{h_i}

claim  H : Hermitian, local
claim  dual of (R + x S) under KW(∂Λ) = S + x R

define H_explicit ≔ − J Σ_v A_v − J Σ_p B_p − Σ_i P_i
                    − x Σ_i σˣ_{d_i} − κ₁ Σ_i σᶻ_{d_i} − κ₂ Σ_i σᶻ_{h_i}
claim  H = H_explicit

define 𝒟 ≔ condense {1, e₁e₂} in D(ℤ₂) ⊠ D(ℤ₂)
claim  𝒟 = D(ℤ₂)
```

执行 `weylc explain examples/toric_gauge_combinators.weyl` 无需展开具体格点尺寸 $L, W$，直接输出推导得到的物理类型与 Exact 层验证结论：

```bash
$ weylc explain examples/toric_gauge_combinators.weyl
bulk : model on Λ, topological order D(ℤ₂), symmetry ℤ₂^(1), exact
R    : model on Λ, topological order D(ℤ₂), symmetry ℤ₂^(1), ∂Λ condenses {1, e}, exact
S    : model on Λ, topological order D(ℤ₂), symmetry ℤ₂^(1), ∂Λ condenses {1, m}, exact
𝒟    : topological order condense {1, e₁e₂} in D(ℤ₂) ⊠ D(ℤ₂) with anyons {1, e₂, m₁m₂, m₁f₂}
claim dual of (R + x S) under KW(∂Λ) = S + x R   [proved: exact bond-algebra identity]
claim H = H_explicit                             [proved: canonical normal form identical]
claim 𝒟 = D(ℤ₂)                                  [proved: modular (S, T) isomorphism]
```

::: info 可信计算基（TCB）不变性
高层组合子不会扩大编译器的可信基。每个组合子展开到核心格点项后（可用 `weylc explain --expand` 查看），类型系统会对展开结果从头重做检查。一旦高层组合规则给出的类型（例如由 $S$ 矩阵预测的编织相位）与微观正规形算出的结果不一致，编译器立即作为内部错误中止。
:::

## 任意子凝聚与 Lagrangian 代数

任意子凝聚通过凝聚一个**交换可分 Frobenius 代数**（可凝聚代数）$\mathcal{A} = \bigoplus_{a \in \mathcal{I}} n_a \, a$（$n_a \in \mathbb{N}$，$n_1 = 1$），把母相 UMTC $\mathcal{C}$ 变为子相 $\mathcal{U} = \mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}$。

### 可凝聚代数与 Lagrangian 代数的静态检查

在程序写下 `condense 𝒜 in 𝒞` 或声明精化类型 `LagAlg<𝒞>` 时，`weyl-topo` 在分圆域 $\mathbb{Q}(\zeta_n)$ 上强制校验四项条件。首先，真空单位元重数须为 $n_1 = 1$，且所有参与凝聚的任意子都必须具有玻色自统计：

$$n_a > 0 \implies \theta_a = 1.$$

其次，量子维数 $\dim(\mathcal{A}) = \sum_{a \in \mathcal{I}} n_a d_a$ 在阿贝尔凝聚中必须整除母相总量子维数 $\mathcal{D}$；当且仅当 $\mathcal{A}$ 为 **Lagrangian 代数**（即子相平凡 $\mathcal{C}_{\mathcal{A}}^{\mathrm{loc}} \simeq \mathrm{Vec}$，对应通向真空的有能隙边界）时取等号：

$$\dim(\mathcal{A}) = \sum_{a \in \mathcal{I}} n_a d_a = \mathcal{D} \iff \mathcal{A} \text{ 为 Lagrangian 代数}.$$

最后，作为 Lagrangian 代数的必要条件，重数向量 $n = (n_a)$ 还须满足模不变性：

$$S \, n = n, \qquad T \, n = n.$$

由于对一般非阿贝尔 MTC 而言模不变性只是必要条件，`weyl-topo` 对 $D(G)$ 采用子群–上闭链对 $(K, \omega)$（$K \le G$ 取共轭类代表，$[\omega] \in H^2(K, U(1))$）进行**构造性枚举**；任何不在枚举表中的重数向量都会被拒绝并报错 `E0372`。

### 禁闭、认同与分裂

在 $\mathcal{A}$ 凝聚之后，母相 $\mathcal{C}$ 中的任意子依次经历禁闭、认同与分裂三种变化。凡与 $\mathcal{A}$ 中某个成分具有非平凡互编织（$M_{ab} \neq 1$，或非局域模结构）的任意子 $b$ 都会产生线性弦张力，在子相 $\mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}$ 中被**禁闭（Confinement）**。留下的退禁闭任意子若通过与 $\mathcal{A}$ 融合相连，则在商相中**认同（Identification）**为同一粒子，即 $b \sim b' \iff \exists a \in \mathcal{A},\; N_{ab}^{b'} > 0$。在非阿贝尔理论中，若退禁闭任意子 $b$ 可通过多条通道吸收 $\mathcal{A}$（存在 $a \neq 1$ 使 $N_{ab}^b > 0$），还会进一步**分裂（Splitting）**为 $\mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}$ 中的多个单任意子，而总量子维数始终守恒：$\dim(\mathcal{C}_{\mathcal{A}}^{\mathrm{loc}}) = \mathcal{D} / \dim(\mathcal{A})$。

以双层示例 `condense {1, e₁e₂} in D(ℤ₂) ⊠ D(ℤ₂)` 为例：由于 $e_1 e_2$ 的拓扑自旋 $\theta(e_1 e_2) = 1 \cdot 1 = 1$，$\mathcal{A} = 1 \oplus e_1 e_2$ 满足玻色条件且 $\dim(\mathcal{A}) = 2$（母相 $\mathcal{D} = 4$）。母相 16 种任意子中，与 $e_1 e_2$ 互统计平凡的有 8 个——$\{1, e_1, e_2, e_1 e_2, m_1 m_2, m_1 f_2, f_1 m_2, f_1 f_2\}$，其余带单层 $m$ 或 $f$ 的 8 个任意子全部禁闭。再按 $b \sim b \times e_1 e_2$ 取商，剩下 4 个等价类 $\{[1], [e_2], [m_1 m_2], [m_1 f_2]\}$，子相总量子维数为 $\mathcal{D} = 4 / 2 = 2$，与 $D(\mathbb{Z}_2)$ 模同构。

### 非阿贝尔示例：$D(S_3)$ 的任意子凝聚与 Lagrangian 代数

对 $D(S_3)$（$\mathcal{D} = 6$），$S_3$ 有 4 个子群共轭类且 $H^2(K, U(1))$ 均平凡，`weyl-topo` 枚举出全部 4 个 Lagrangian 代数，同时支持非 Lagrangian 的部分凝聚：

```weyl
given  G : symmetric group S₃
given  𝒞 : topological order D(G)

-- 非 Lagrangian 凝聚：凝聚一维玻色符号荷 B（d_B = 1）
define 𝒰_B ≔ condense {1 ⊕ B} in 𝒞
claim  𝒰_B = D(ℤ₃)                     -- D(S₃) / {1, B} ≅ D(ℤ₃)，总量子维数 6 / 2 = 3

-- D(S₃) 的全部四个 Lagrangian 代数，维数均为 6 = 𝒟
claim  1 ⊕ B ⊕ 2 C : Lagrangian algebra of 𝒞   -- K = {1}   （粗糙 / 纯电型）
claim  1 ⊕ C ⊕ D   : Lagrangian algebra of 𝒞   -- K = ℤ₂    （部分对称破缺）
claim  1 ⊕ B ⊕ 2 F : Lagrangian algebra of 𝒞   -- K = ℤ₃    （电磁混合型）
claim  1 ⊕ D ⊕ F   : Lagrangian algebra of 𝒞   -- K = S₃    （光滑 / 纯磁型）
```

注意 $\mathcal{A}_{\{1\}} = 1 \oplus B \oplus 2 C$ 中出现非平凡重数 $n_C = 2$：因为 $d_C = 2$，总维数 $1 + 1 + 2 \times 2 = 6 = \mathcal{D}$。在 $\mathcal{A} = 1 \oplus B$ 凝聚下，满足 $B \times C = C$ 的二维任意子 $C$ 分裂为 $D(\mathbb{Z}_3)$ 的两个阿贝尔任意子，而三维磁通任意子 $D, E$ 被禁闭。

## 固定点凝聚判定与编织自检

Weyl 严格区分**微观几何终止**与**动力学凝聚相**。声明 `given ∂Λ : boundary of Λ at y = 0 with dangling edges d_i` 只规定边界的边、顶点与截断项位置，本身不赋予任何凝聚精化类型。真正的凝聚判定发生在 `claim ∂Λ condenses {1, e} at x = 0, κ₁ = 0, κ₂ = 0` 这类固定点断言中，由规则 `T-Bdy` 在指定的可解稳定子固定点上执行：类型器通过边界端点弦对稳定子中心化子的商空间算出可吸收荷，而不要求裸创生算符与整个微扰哈密顿量对易。一旦离开固定点进入 `H = H₀ + V`，编译器仅保留 `at x = 0, κ₁ = 0, κ₂ = 0` 的标注，绝不把固定点的凝聚相外推到有限耦合 $(x, \kappa_1, \kappa_2)$。

::: warning 非法凝聚与编织不一致的编译期诊断
一旦声称了错误的凝聚子群，或试图凝聚非玻色任意子，编译器在展开微扰级数前就会静态拒绝：

```bash
error[E0311]: the fixed-point condensation claim disagrees with the stabilizer quotient
  --> toric_boundary.weyl:23:8
   |  claim ∂top condenses {1, e} at x = 0, κ₁ = 0, κ₂ = 0
   |  the smooth termination has truncated stars and absorbs m
   = help: state the proven fixed-point subgroup {1, m}

error[E0360]: claimed algebra {1, f} is not a valid condensable algebra of D(ℤ₂)
  --> bad_condense.weyl:9:12
   |  anyons with n_a > 0 must be bosons (θ_a = 1), but θ(f) = −1
```
:::

此外，对任意两个绑定了任意子标签（如 `e ↔ A_v = −1`、`m ↔ B_p = −1`）且交叉数为 $k$ 的弦算符，规则 `T-Braid` 会把范畴层用模 $S$ 矩阵算出的对易相位 $\epsilon_{\mathrm{cat}} = M(\alpha, \beta)^k$，与 `weyl-canonical` 通过 Pauli 辛内积算出的 $\epsilon_{\mathrm{symp}} = (-1)^{\omega(g_a, g_b)}$ 独立比对；任何不匹配都会报 `E0340`，构成类型层与内核层的免费双向自检。

## 内部数据结构与静态检查复杂度

在 `weyl-topo` 与 `weyl-types` 内部，拓扑序与精化谓词存为不可变驻留结构，其全部检查代价均与符号格点尺寸 $(L, W)$ 无关：

```rust
pub struct PreMetricGroup {
    pub order: usize,                 // 阿贝尔 D(G) 时 |A| = |G|^2
    pub spins: Vec<Cyclotomic>,       // Q(zeta_n) 上的拓扑自旋 theta(a)
    pub braiding: Vec<Cyclotomic>,    // 互编织 M(a, b) = theta(a + b) / (theta(a) * theta(b))
}

pub struct LagAlg {
    pub parent: TopoId,
    pub multiplicities: Vec<u32>,     // 重数向量 n_a，满足 n_1 = 1 且 sum n_a d_a = D
    pub witness: Option<(SubgroupId, Cocycle2Id)>, // 构造性 (K, omega) 见证
}
```

| 静态检查项 | `weyl-topo` 算法 | 复杂度 | 是否依赖格点尺寸 $L$ |
| --- | --- | --- | --- |
| 阿贝尔 Lagrangian 精化（`Lagrangian<T>`） | 检验 $\|L\|^2 = \|A\|$ 与 $\theta\|_L = 1$ | $O(\|L\|)$ | 否 |
| 非阿贝尔 `LagAlg<T>` 枚举 | 按共轭类枚举 $(K, \omega)$ 与 $H^2(K, U(1))$ | $O(\|\mathrm{Sub}(G)\| \cdot \|H^2\|)$ | 否 |
| 3-上闭链条件（$\delta \omega = 1$） | $G^4$ 有限表有界穷举 | $O(\|G\|^4)$ | 否 |
| 固定点凝聚判定（`T-Bdy`） | 在边界区域代表元上计算稳定子中心化子商空间 | $O(C \cdot K \cdot R^d)$ | 否 |
| 编织一致性自检（`T-Braid`） | 比对 $M(\alpha, \beta)^k$ 与 Pauli 辛积 $(-1)^{\omega(g_a, g_b)}$ | $O(R^d)$ | 否 |

