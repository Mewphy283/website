---
title: 边界理论、对称破缺与张量网络
description: 由子群–上闭链对 (K, ω) 分类的有能隙边界、非阿贝尔量子双 D(G) 的带状算符一致性求解、体–边凝聚函子、折叠技巧与畴壁，以及 MPO/PEPS 虚指标对称张量表示。
group: 凝聚态物理
subgroup: 边界与对称性
order: 8
---

2+1 维拓扑有序相的有能隙边界远不只是晶格截断：它同时编码了边界上的自发对称破缺（SSB）、投影表示以及体融合范畴上的模范畴结构。Weyl 将有能隙边界、拓扑畴壁与带状算符一致性方程统一为带类型检查的一等语言对象——既覆盖阿贝尔 Toric Code 的粗糙/光滑边界，也覆盖非阿贝尔 Kitaev 量子双 $D(G)$ 与 MPO 对称张量网络表示。

## 有能隙边界分类：$(K, \omega)$ 与 Lagrangian 代数

对无扭曲的 2+1 维 Kitaev 量子双 $D(G) \simeq \mathcal{Z}(\mathrm{Vec}_G)$，通向真空的有能隙边界在局域幺正等价下由子群–上闭链对 $(K, [\omega])$ 完备分类：其中 $K \le G$（取共轭类代表）是边界上未破缺的剩余规范对称性子群，而 $[\omega] \in H^2(K, U(1))$ 是满足 $\omega(k_1, k_2)\omega(k_1 k_2, k_3) = \omega(k_2, k_3)\omega(k_1, k_2 k_3)$ 的 2-上闭链上同调类，刻画边界上的 1+1 维投影 SPT 扭曲。

等价地，每个 $(K, \omega)$ 唯一决定 $D(G)$ 中的一个 **Lagrangian 代数** $\mathcal{A}(K, \omega) = \bigoplus_{a \in \mathcal{I}} n_a(K, \omega) \, a$（满足 $\sum_a n_a d_a = |G|$），以及 $\mathrm{Vec}_G$ 上的一个**模范畴** $\mathcal{M}(K, \omega) \simeq \mathrm{Vec}_G^{(K, \omega)}$。

| 体相 $D(G)$ | 子群 $K$ | $H^2(K, U(1))$ | Lagrangian 代数 $\mathcal{A}(K, \omega)$ | 物理边界类型 |
| --- | --- | --- | --- | --- |
| $D(\mathbb{Z}_2)$ | $K = \mathbb{Z}_2$ | 平凡 | $1 \oplus e$ | 粗糙边界（$e$ 凝聚，$\mathbb{Z}_2$ 未破缺） |
| $D(\mathbb{Z}_2)$ | $K = \{1\}$ | 平凡 | $1 \oplus m$ | 光滑边界（$m$ 凝聚，$\mathbb{Z}_2 \to \{1\}$ SSB） |
| $D(S_3)$ | $\{1\}, \mathbb{Z}_2, \mathbb{Z}_3, S_3$ | 均平凡 | 4 个代数（维数均为 $6$） | 纯磁型、部分 SSB、电磁混合型、纯电型 |
| $D(\mathbb{Z}_2 \times \mathbb{Z}_2)$ | $K = \mathbb{Z}_2 \times \mathbb{Z}_2$ | $\mathbb{Z}_2$（$\omega_0, \omega_1$） | 同一 $K$ 对应 2 个不同代数 | 平凡边界 vs. 扭曲簇态 SPT 边界 |

在左边界为 $(K, \omega)$、右边界为 $(K', \omega')$ 的有限柱面上，基态简并度直接由两条边界的 Lagrangian 重数向量内积给出：

$$\mathrm{GSD}(K, \omega;\, K', \omega') = \sum_{a \in \mathcal{I}} n_a(K, \omega) \, n_a(K', \omega').$$

当上闭链均平凡（$\omega = \omega' = 1$，纯 SSB 边界）时，该式精确化简为双陪集个数 $|K \backslash G / K'|$。

## Toric Code 的粗糙边界与光滑边界

在 `examples/toric_boundary.weyl` 中，$y = 0$ 处的下边界 $\partial \Lambda$ 带有悬挂边 $d_i$ 与三体边界格面算符 $P_i = \sigma^z_{d_i}\sigma^z_{h_i}\sigma^z_{d_{i+1}}$，而 $y = W$ 处的上边界 $\partial_{\mathrm{top}}$ 无悬挂边，保留三体截断星算符 $A_{i,W} = \sigma^x_{h_{i-1,W}}\sigma^x_{h_{i,W}}\sigma^x_{u_{i,W-1}}$：

```weyl
define P_i ≔ σᶻ_{d_i} σᶻ_{h_i} σᶻ_{d_{i+1}}   for i ∈ cells(∂Λ)
define H₀  ≔ − J Σ_v A_v − J Σ_p B_p − Σ_i P_i
define V   ≔ − x Σ_i σˣ_{d_i} − κ₁ Σ_i σᶻ_{d_i} − κ₂ Σ_i σᶻ_{h_i}

claim  ∂Λ condenses {1, e}   at x = 0, κ₁ = 0, κ₂ = 0
claim  ∂top condenses {1, m} at x = 0, κ₁ = 0, κ₂ = 0
```

在 $x = \kappa_1 = \kappa_2 = 0$ 固定点处，单个 $\sigma^z_{d_i}$ 仅在 $v_{i,0}$ 处创生一个体 $e$ 任意子且与全部 $P_i, B_p$ 对易，直接证明 $e$ 在 $\partial \Lambda$ 上凝聚。一旦加入 $-x \sum_i \sigma^x_{d_i}$，边界便沿一维横场 Ising 链 $H_\partial = -\sum_i \tau^x_{i+1/2} - x \sum_i \tau^z_{i-1/2}\tau^z_{i+1/2}$ 发生边界相变，从 $x = 0$ 的粗糙（$e$ 凝聚）固定点连续过渡至 $x \to \infty$ 的光滑（$m$ 凝聚）固定点，并在 $x = 1$ 处精确满足 Kramers–Wannier 自对偶。

## 非阿贝尔量子双 $D(G)$ 的边界理论

对非阿贝尔有限群 $G$，每条有向边上放置群代数 qudit $\mathbb{C}[G]$（`Qudit<G>`），基为 $\{|g\rangle : g \in G\}$。左右正则平移 $L_+^g|h\rangle = |gh\rangle$、$L_-^g|h\rangle = |hg^{-1}\rangle$ 与对角投影 $T^h = |h\rangle\langle h|$ **不满足**纯相位交换律（$L_+^g T^h = T^{gh} L_+^g$）。因此 `weyl-types` 将其归为 `Ungraded` 代数种类 `GroupQudit<G>`，单点算符在 $\mathbb{Q}(\zeta_{\exp(G)})$ 上唯一写成正规形 $\sum_{h,k \in G} c_{h,k} L_+^h T^k$，服从 $O(1)$ 查表的广义置换乘法与伴随规则：

$$(L_+^h T^k)(L_+^{h'} T^{k'}) = \delta_{k,\, h' k'} \, L_+^{h h'} T^{k'}, \qquad (L_+^h)^\dagger = L_+^{h^{-1}}, \qquad (T^k)^\dagger = T^k.$$

当 $G$ 为阿贝尔群时，编译器自动退化回分次群 $\Gamma = G \times \hat{G}$ 的查表快速路径（对 $G = \mathbb{Z}_2$，内置同构 $L_+^{-1} = \sigma^x$、$T^{+1} - T^{-1} = \sigma^z$ 可把 `Qudit<ℤ₂>` 直接与 `Qubit` 版本互检）。

### 微观对易投影子边界（`quantum_double_boundary.weyl`）

```weyl
model  quantum double D(G) with a gapped boundary of type K

given  G : finite group
given  K : subgroup of G
given  Λ : oriented square lattice on a half-plane,   ∂Λ : boundary of Λ at y = 0
given  |g⟩ : basis of ℂ[G] on edges(Λ)                for g ∈ G

define L₊^g ≔ Σ_{h ∈ G} |g h⟩⟨h|
define L₋^g ≔ Σ_{h ∈ G} |h g⁻¹⟩⟨h|
define T^h  ≔ |h⟩⟨h|

define A_v^g ≔ ∏_{l out of v} L₊^g_l · ∏_{l into v} L₋^g_l
define A_v   ≔ 1/|G| Σ_{g ∈ G} A_v^g
define B_p   ≔ projector onto holonomy(∂p) = 1

define A_v^K ≔ 1/|K| Σ_{k ∈ K} A_v^k                  for v ∈ vertices(∂Λ)
define T_l^K ≔ Σ_{k ∈ K} T^k_l                        for l ∈ edges(∂Λ)

define H ≔ − Σ_{v ∉ ∂Λ} A_v − Σ_p B_p − Σ_{v ∈ ∂Λ} A_v^K − Σ_{l ∈ ∂Λ} T_l^K

claim  A_v^g : unitary,  and  g ↦ A_v^g : representation of G
claim  A_v, B_p, A_v^K, T_l^K : projector
claim  all terms of H commute

given  𝒞 : topological order D(G)
claim  ∂Λ condenses 𝒜(K) : Lagrangian algebra of 𝒞
claim  dim ground space on a cylinder with boundaries K, K′ = Σ_a n_a(K) n_a(K′)

check  all claims for G = S₃, K ∈ subgroups(S₃)
theorem for all G, K :  [A_v^K, T_l^K] = 0
        falsify on G ∈ {ℤ₂, S₃, D₄}
```

同一模型可以定义多个边界哈密顿量。在凝聚或柱面简并度声明末尾写 `under H`，即可指定要检验的微观边界项。例如，`claim ∂Λ condenses 𝒜(K) : Lagrangian algebra of 𝒞 under H` 选取上面的 `H`。

### 从带状算符一致性条件反解边界（`ribbon_boundary.weyl`）

`Ribbon(G)` 默认使用固定通量乘法。两个基元的通量标签相同时，保留该标签并按顺序相乘第二个标签。通量不同时，乘积为零。下面的方程要求解满足幂等性、真空条件与模变换不变性的系数。

```weyl
model  boundaries of the quantum double D(G) from the consistency conditions

given  G : finite group
given  a : unknown coefficients of Ribbon(G)

solve for a such that  a a = a,  a Ω = Ω,  S[a] = a,  T[a] = a   modulo G   for G ∈ {ℤ₂, S₃}
```

`modulo G` 将共轭的解归为同一轨道。例如，S₃ 的三个二阶子群互相共轭，对应的投影子可以各不相同。求解器报告的完备性只针对列出的方程。

### 固定通量与端点复合

运行 `weylc run examples/ribbon_composition.weyl`，比较同一个子群投影子 `A[K]` 在两种乘法下的作用。对 S₃ 的二阶子群 K，`Ribbon(G, fixed)` 的结果 `p` 在 g ∈ K 时有非零的 `F[g,t]` 系数，而 `Ribbon(G, endpoint)` 的结果 `q` 要求 t⁻¹gt ∈ K。先比较系数，再看环面基态投影，两者满足 `ground[p] = ground[q]`。

### $D(S_3)$ 柱面基态简并度矩阵

对体相为 $D(S_3)$、左右边界子群取 $K, K' \in \{\{1\}, \mathbb{Z}_2, \mathbb{Z}_3, S_3\}$ 的柱面，`check all claims for G = S₃, K ∈ subgroups(S₃)` 会在全部 16 组边界配对上精确核验 $\sum_a n_a(K) n_a(K') = |K \backslash S_3 / K'|$：

| 左边界 $K$ \ 右边界 $K'$ | $\{1\}$（$1 \oplus B \oplus 2C$） | $\mathbb{Z}_2$（$1 \oplus C \oplus D$） | $\mathbb{Z}_3$（$1 \oplus B \oplus 2F$） | $S_3$（$1 \oplus D \oplus F$） |
| --- | --- | --- | --- | --- |
| $\{1\}$ | $6$ | $3$ | $2$ | $1$ |
| $\mathbb{Z}_2$ | $3$ | $2$ | $1$ | $2$ |
| $\mathbb{Z}_3$ | $2$ | $1$ | $2$ | $3$ |
| $S_3$ | $1$ | $2$ | $3$ | $6$ |

## 体–边凝聚函子与畴壁（折叠技巧）

当体相任意子 $a \in \mathcal{C}$ 靠近标记为 $\mathcal{A}$ 的有能隙边界 $\partial \Lambda$ 时，它通过**体–边凝聚函子**映射到边界激发的融合范畴：

$$F_{\mathcal{A}} : \mathcal{C} \longrightarrow \mathcal{C}_{\mathcal{A}} \simeq \mathrm{Fun}_{\mathrm{Vec}_G}(\mathcal{M}, \mathcal{M}),$$

其中对 $D(G)$ 的 $K = G$ 边界有 $\mathcal{C}_{\mathcal{A}} \simeq \mathrm{Vec}_G$，对 $K = \{1\}$ 边界有 $\mathcal{C}_{\mathcal{A}} \simeq \mathrm{Rep}(G)$。凡满足 $n_a > 0$ 的任意子，其像中包含重数为 $n_a$ 的平凡边界激发 $\mathbf{1}_\partial$，意味着它可以在边界上无能隙代价地被吸收。

### 折叠技巧与可逆/不可逆畴壁

两个 2+1 维拓扑相 $\mathcal{C}_1$ 与 $\mathcal{C}_2$ 之间的 1+1 维有能隙畴壁，可以通过沿畴壁**折叠**平面等价为叠放相 $\mathcal{C}_1 \boxtimes \overline{\mathcal{C}}_2$（其中 $\overline{\mathcal{C}}_2$ 拓扑自旋取共轭 $\bar{\theta}_a = \theta_a^*$）的有能隙边界：

```weyl
-- 折叠技巧：D(ℤ₂) 与 D(ℤ₂) 之间的畴壁即 D(ℤ₂) ⊠ D(ℤ₂) 的 Lagrangian 代数
define 𝒲_triv ≔ {1, e₁e₂, m₁m₂, f₁f₂}         -- 平凡恒等畴壁
define 𝒲_em   ≔ {1, e₁m₂, m₁e₂, f₁f₂}         -- 可逆 e ↔ m 对偶畴壁
define 𝒲_ee   ≔ {1, e₁, e₂, e₁e₂}             -- 不可逆因子化粗糙–粗糙畴壁
claim  𝒲_em : Lagrangian algebra of D(ℤ₂) ⊠ D(ℤ₂)
```

在 $D(\mathbb{Z}_2) \boxtimes D(\mathbb{Z}_2)$ 中，`weyl-topo` 自动枚举出全部 6 个 Lagrangian 子群：2 条可逆畴壁（恒等与 $e \leftrightarrow m$ 交换）以及 4 条不可逆因子化畴壁（$\{e, m\} \times \{e, m\}$）。

## MPO 与 PEPS 虚指标对称张量表示及 LU 见证

在 2+1 维拓扑序的张量网络描述中，固定点基态由 **$G$-单射**（一般情形为 **MPO-单射**）投影纠缠对态（PEPS）给出。体相局部张量 $A^s_{\alpha\beta\gamma\delta}$ 对作用在虚指标上的矩阵乘积算符（MPO）$O_g$ 满足**拉穿条件（pulling-through condition）**：

$$\sum_{\alpha'\beta'} (O_g)_{\alpha\beta,\alpha'\beta'} A^s_{\alpha'\beta'\gamma\delta} = \sum_{\gamma'\delta'} A^s_{\alpha\beta\gamma'\delta'} (O_g)_{\gamma'\delta',\gamma\delta},$$

其中无扭曲 $D(G)$ 对应的虚对称代数为群代数 $\mathbb{C}[G]$（一般弦网模型对应融合范畴 MPO 代数）。

在有能隙边界 $(K, \omega)$ 处截断 PEPS，等价于在边界上粘贴一条作为模范畴对象的一维边界矩阵乘积态（MPS），其虚指标键空间按 $K$ 的 $\omega$-投影表示变换。在两条边界 $K$ 与 $K'$ 之间的有限柱面上，对平坦对 $(x, h)$ 精确求秩即可重现完整的 $D(G)$ 柱面基态简并度（含稳定子扇区），而限制到 $h = e$ 则给出双陪集秩 $|K \backslash G / K'|$。

`weyl-topo` 在 $\mathbb{Q}(\zeta_n)$ 上实现了带类型腿的精确稀疏张量（`tensor.rs`、`peps.rs`、`lu.rs`），将弦网哈密顿量、$H^3$ 上同调与有限深度局域幺正（LU）见证串联成完整闭环（见 `examples/string_net_peps_mpo.weyl`）：

```weyl
define A, O       ≔ StringNetPEPS(Fibonacci)
define A_ds, O_ds ≔ StringNetPEPS(Vec_ℤ₂^ω)
define A_g        ≔ GInjectivePEPS(S₃)

claim O[τ] pulls through A
claim O_a O_b = Σ_c N_ab^c O_c
claim PEPS(Fibonacci) is ground state of LevinWen(Fibonacci, Λ)
claim class of MPO(Vec_ℤ₂^ω) in H³(ℤ₂, U(1)) = [1]
claim A_g : G-injective

define U ≔ LUCircuit([H(0), H(1)]; [CNOT(0,1)])
claim  U : depth 2 unitary
claim  U Z(0) U† = X(0) * X(1)
claim  D(ℤ₂) ≁_LU D^ω(ℤ₂)
```

当用户写错 MPO 导致拉穿条件失败时（`examples/peps_pulling_through_invalid.weyl`），`weylc check` 以 **E0373** 报错并精确指出失败腿名、指标坐标以及左右两侧振幅。有限深度 LU 见证检查器验证每层门支撑互不相交、幺正性（含度规下的 $\eta^{-1} B^\dagger \eta$）以及逐层共轭 $U H_0 U^\dagger = H_1$；不等价一侧（`≁_LU`）则由环面 GSD、模 $T$ 谱与 $H^3$ 上同调类等精确不变量分离。

## Weyl 如何校验边界哈密顿量

无论是阿贝尔稳定子边界还是非阿贝尔 `Qudit<G>` 边界，Weyl 在运行任何数值或微扰内核之前都会执行三项静态检查：

| 检查内容 | 规则 / Pass | 内部机制 | 失败诊断码 |
| --- | --- | --- | --- |
| 厄米性与局域性 | `T-Ham` | 在 `GroupQudit<G>` 正规形中核验 $c_{h,k} = \overline{c_{h^{-1}, hk}}$；支撑直径 $\le R_{\max}$ | `E0301`（非厄米）、`E0201`（非局域） |
| 对易投影子 | `T-Comm` | 在支撑交集 $s$ 上以 $O(\|G\|^{2s})$ 精确计算 $[a,b] = 0$（与 $L$ 无关），并验证 $P^2 = P$ | `E0413`（$H_0$ 不对易）、`E0371`（`Ungraded` 冲突） |
| 边界激发融合 | `T-Bdy` | 由边界带状商模算出吸收重数 $n^\partial_a$，并与 $(K, \omega)$ 构造性枚举表比对 | `E0372`（非法 `LagAlg`）、`E0373`（微观 $n^\partial \neq n$） |

当边界声明违反上述任一规则时，`weylc check` 在下沉到数值或符号求解器前直接指出代数障碍：

```bash
error[E0372]: claimed Lagrangian algebra is not in the constructive (K, ω) enumeration of D(S₃)
  --> bad_s3_bdy.weyl:26:8
   |  claim ∂Λ condenses (1 ⊕ 2 B ⊕ C ⊕ D) : Lagrangian algebra of 𝒞
   |  multiplicity vector satisfies dim = 6 but fails modular invariance (S·n ≠ n)
   = help: valid Lagrangian algebras of D(S₃) are {1⊕B⊕2C, 1⊕C⊕D, 1⊕B⊕2F, 1⊕D⊕F}

warning[W0376]: `solve` returned a 1-dimensional component of Ribbon(G) projectors
  --> ribbon_boundary.weyl:6:1
   |  component #2 has dim = 1 (continuous gauge family under residual conjugation)
   = help: add or widen `modulo G` if gauge-equivalent projectors should be quotiented
```

::: tip 有限实例精确检验 + 一般定理证明流水线
在 `quantum_double_boundary.weyl` 中，`check all claims for G = S₃, K ∈ subgroups(S₃)` 由 `weyl-topo` 与 `weyl-canonical` 在具体群 $S_3$ 上精确检验所有投影子、对易子与柱面简并度；而 `theorem for all G, K : [A_v^K, T_l^K] = 0` 会先在有限群 $\{\mathbb{Z}_2, S_3, D_4\}$ 上尝试反例证伪，再把全称量化命题交给 Lean 4 定理后端完成一般性证明。
:::
