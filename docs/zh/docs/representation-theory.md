---
title: 群表示论与量子双 D(G)
description: 在 Weyl 中符号化处理有限群代数 ℂ[G]、共轭类、特征标表、不可约表示与 Clebsch–Gordan 重数，让对称群作用在算符上，构造 Kitaev 量子双 D(G) 的任意子与带状算符，并完成 Ribbon(G) 边界求解。
group: 数学物理
subgroup: 群与表示论
order: 11
---

有限群表示论与 Kitaev 量子双模型 $D(G)$ 是非阿贝尔拓扑序与离散规范理论的代数核心。Weyl 在 `weyl-topo`、`weyl-rep` 与 `weyl-types` 中把有限群、不可约表示、中心化子与 `Ribbon(G)` 代数作为一等符号对象，在精确分圆域 $\mathbb{Q}(\zeta_n)$ 上自动计算特征标表、融合规则、边界投影子与有能隙边界分类，全程无需构造指数级稠密矩阵。

## 有限群代数、特征标与 Clebsch–Gordan 分解

对任意有限群 $G$，群代数 $\mathbb{C}[G]$ 是以 $\{|g\rangle : g \in G\}$ 为标准正交基的 $|G|$ 维希尔伯特空间，配备左右正则表示与对角投影算符：

$$L_+^g |h\rangle = |g h\rangle, \qquad L_-^g |h\rangle = |h g^{-1}\rangle, \qquad T^h |g\rangle = \delta_{g,h}|g\rangle.$$

由 Artin–Wedderburn 定理，$\mathbb{C}[G] \cong \bigoplus_{\pi \in \mathrm{Irrep}(G)} \mathrm{End}(V_\pi)$，从而 $\sum_\pi d_\pi^2 = |G|$（$d_\pi = \dim V_\pi$）。每个不可约表示 $\pi$ 在同构意义下由其特征标 $\chi_\pi(g) = \operatorname{Tr}_{V_\pi}(\pi(g))$ 唯一确定；特征标在共轭类 $[g] = \{hgh^{-1} : h \in G\}$ 上为常数，满足 Schur 正交关系与融合重数公式：

$$\frac{1}{|G|} \sum_{g \in G} \chi_\pi(g)^* \chi_\sigma(g) = \delta_{\pi,\sigma}, \qquad N_{\pi\sigma}^\tau = \frac{1}{|G|} \sum_{g \in G} \chi_\pi(g)\chi_\sigma(g)\chi_\tau(g)^*.$$

其中 $N_{\pi\sigma}^\tau \in \mathbb{Z}_{\ge 0}$ 即 **Clebsch–Gordan 分解** $V_\pi \otimes V_\sigma \cong \bigoplus_\tau N_{\pi\sigma}^\tau V_\tau$ 的重数。

以最小非阿贝尔群 $S_3 = \langle r, s \mid r^3 = s^2 = 1,\, srs = r^{-1}\rangle$ 为例，其在 $\mathbb{Q}$ 上的精确特征标表为：

| 不可约表示 $\pi$ | 维数 $d_\pi$ | $[e]$（阶 1） | $[r] = \{r, r^2\}$（阶 2） | $[s] = \{s, sr, sr^2\}$（阶 3） |
| :--- | :---: | :---: | :---: | :---: |
| $\mathbf{1}$（平凡表示） | $1$ | $1$ | $1$ | $1$ |
| $\mathbf{1}_-$（符号表示） | $1$ | $1$ | $1$ | $-1$ |
| $\mathbf{2}$（标准二维表示） | $2$ | $2$ | $-1$ | $0$ |

对于二面体群 $D_4$（$|D_4| = 8$），`weyl-topo` 同样自动导出其 5 个共轭类、4 个一维表示（$\mathbf{1}, \mathbf{1}_a, \mathbf{1}_b, \mathbf{1}_{ab}$）与 1 个二维表示 $\mathbf{2}$（满足 $1^2+1^2+1^2+1^2+2^2 = 8$），并用 Dixon 方法构造显式表示矩阵（`MatrixIrrep`）。融合重数 $N_{\pi\sigma}^\tau$ 由特征标给出；不计算显式 Clebsch–Gordan 张量。

## Kitaev 量子双 $D(G)$ 与 `weyl-topo` 中的中心化子计算

Kitaev 量子双 $D(G)$ 的基本任意子激发（dyon）由数对 $a = ([g], \pi)$ 标记，其中 $[g]$ 为 $G$ 的共轭类（磁通），$\pi \in \mathrm{Irrep}(Z_G(g))$ 为代表元 $g$ 的**中心化子** $Z_G(g) = \{h \in G : hg = gh\}$ 的不可约表示（电荷）。`weyl-topo` 仅凭群乘法表即可在分圆域 $\mathbb{Q}(\zeta_{\exp(G)})$ 上算出完整模张量范畴（MTC）数据：每个任意子的量子维数为 $d_{([g],\pi)} = |[g]| \cdot \dim(\pi)$（满足 $\sum_a d_a^2 = |G|^2$），拓扑自旋（$T$ 矩阵对角元）为 $\theta_{([g],\pi)} = \chi_\pi(g) / \dim(\pi)$，而模 $S$ 矩阵写作

$$S_{([g],\pi),([h],\sigma)} = \frac{1}{|G|} \sum_{\substack{g' \in [g],\, h' \in [h] \\ g' h' = h' g'}} \chi_\pi\!\left(k_{g'}^{-1} h' k_{g'}\right)^* \chi_\sigma\!\left(k_{h'}^{-1} g' k_{h'}\right)^*,$$

其中 $k_{g'} g k_{g'}^{-1} = g'$ 将共轭类元素拉回规范中心化子。

对于 $D(S_3)$（$|S_3|^2 = 36$），三个中心化子 $Z_{S_3}(e) = S_3$、$Z_{S_3}(r) = \mathbb{Z}_3$、$Z_{S_3}(s) = \mathbb{Z}_2$ 给出全部 8 种任意子（$\omega = e^{2\pi i/3}$）：

| 任意子 | 共轭类 $[g]$ | 中心化子 $Z_G(g)$ | 不可约表示 $\pi$ | 量子维数 $d_a$ | 拓扑自旋 $\theta_a$ |
| :--- | :--- | :--- | :--- | :---: | :---: |
| $A$（真空） | $\{e\}$ | $S_3$ | $\mathbf{1}$ | $1$ | $+1$ |
| $B$ | $\{e\}$ | $S_3$ | $\mathbf{1}_-$ | $1$ | $+1$ |
| $C$ | $\{e\}$ | $S_3$ | $\mathbf{2}$ | $2$ | $+1$ |
| $D$ | $\{s, sr, sr^2\}$ | $\mathbb{Z}_2$ | $+$ | $3$ | $+1$ |
| $E$ | $\{s, sr, sr^2\}$ | $\mathbb{Z}_2$ | $-$ | $3$ | $-1$ |
| $F$ | $\{r, r^2\}$ | $\mathbb{Z}_3$ | $1$ | $2$ | $+1$ |
| $G$ | $\{r, r^2\}$ | $\mathbb{Z}_3$ | $\omega$ | $2$ | $\omega$ |
| $H$ | $\{r, r^2\}$ | $\mathbb{Z}_3$ | $\omega^2$ | $2$ | $\omega^2$ |

核验总量子维数平方：$\sum_a d_a^2 = 1^2 + 1^2 + 2^2 + 3^2 + 3^2 + 2^2 + 2^2 + 2^2 = 36 = |S_3|^2$。对 $D(D_4)$，5 个中心化子共产生 22 种简单任意子，总量子维数 $\mathcal{D} = |D_4| = 8$。

## 顶点/格面投影子与带状算符 $F_\rho^{h,g}$

在每条边放置 $\mathbb{C}[G]$ 的有向格点 $\Lambda$ 上，体哈密顿量由互相对易的顶点投影子 $A_v = \frac{1}{|G|}\sum_{g\in G} A_v^g$ 与格面投影子 $B_p$ 构成。沿原格与对偶格交替路径（带状区域 $\rho$）创生并输运任意子的**带状算符（ribbon operator）** $F_\rho^{h,g}$ 满足 $D(G)$ Hopf 代数的乘法与余乘法规则：

$$F_\rho^{h_1, g_1} F_\rho^{h_2, g_2} = \delta_{g_1, g_2}\, F_\rho^{h_1 h_2, g_1}, \qquad F_{\rho_1 \rho_2}^{h, g} = \sum_{k \in G} F_{\rho_1}^{h, k} \, F_{\rho_2}^{k^{-1} h k,\, k^{-1} g}.$$

下面的边界投影子 $A_v^K$ 与 $T_l^K$ 实现子群 $K \le G$ 对应的 $(K,1)$ 边界，其中边界 2-上闭链平凡。

```weyl
model  quantum double D(G) with a gapped boundary of type K

given  G : finite group
given  K : subgroup of G
given  Λ : oriented square lattice on a half-plane,   ∂Λ : boundary of Λ at y = 0
given  |g⟩ : basis of ℂ[G] on edges(Λ)                 for g ∈ G

define L₊^g ≔ Σ_{h ∈ G} |g h⟩⟨h|
define L₋^g ≔ Σ_{h ∈ G} |h g⁻¹⟩⟨h|
define T^h  ≔ |h⟩⟨h|

define A_v^g ≔ ∏_{l out of v} L₊^g_l · ∏_{l into v} L₋^g_l
define A_v   ≔ 1/|G| Σ_{g ∈ G} A_v^g
define B_p   ≔ projector onto holonomy(∂p) = 1

define A_v^K ≔ 1/|K| Σ_{k ∈ K} A_v^k                   for v ∈ vertices(∂Λ)
define T_l^K ≔ Σ_{k ∈ K} T^k_l                         for l ∈ edges(∂Λ)

define H ≔ − Σ_{v ∉ ∂Λ} A_v − Σ_p B_p − Σ_{v ∈ ∂Λ} A_v^K − Σ_{l ∈ ∂Λ} T_l^K

claim  A_v^g : unitary,  and  g ↦ A_v^g : representation of G
claim  A_v, B_p, A_v^K, T_l^K : projector
claim  all terms of H commute

given  𝒞 : topological order D(G)
claim  ∂Λ condenses 𝒜(K) : Lagrangian algebra of 𝒞
claim  dim ground space on a cylinder with boundaries K, K′ = Σ_a n_a(K) n_a(K′)

check  all claims for G = S₃, K ∈ subgroups(S₃)
check  all claims for G = D₄, K ∈ subgroups(D₄)

theorem for all G, K :  [A_v^K, T_l^K] = 0
        falsify on G ∈ {ℤ₂, S₃, D₄, Q₈}
```

### 有限实例检查（`check`）与一般定理证明（`theorem`）

上述声明由两条互补的验证路径分别承接。`check` 针对具体有限群（如 $S_3$、$D_4$）在 `Qudit<G>` 上执行精确算符代数检查，并将柱面基态简并度 $\mathrm{GSD}(K, K') = \sum_a n_a(K) n_a(K')$ 与 `weyl-topo` 算出的 Lagrangian 代数重数 $n_a(K)$ 逐项核对。`theorem` 则面向全称量化命题（`for all G : finite group`）：它先在 `falsify` 列表中运行有限群反例搜索以迅速排除错误猜想，确认无反例后再经 `weyl-lean` 翻译为 Lean 4 代码完成一般性形式化证明。

## 反解 `Ribbon(G)` 边界代数（`solve`）

`solve` 在分圆域 $\mathbb{Q}(\zeta_n)$ 上求解下列四个标量系数一致性方程。求解器报告完备时，已列出这些方程的全部解（按 $G$ 共轭分轨）。这个完备性结论不能推及任意非阿贝尔群的范畴有能隙边界分类。

```weyl
model  boundaries of the quantum double D(G) from the consistency conditions

given  G : finite group
given  a : unknown coefficients of Ribbon(G)

solve for a such that  a a = a,  a Ω = Ω,  S[a] = a,  T[a] = a   modulo G   for G ∈ {ℤ₂, S₃}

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

`weyl-num` 的求解管线（`crates/weyl-num/src/solve/`）全部由 Rust 实现，依次完成线性预处理、模素数 Gröbner 基构造、精确核验与不可约分量分解。预处理阶段先在 $\mathbb{Q}(\zeta_n)$ 上消去 $a\Omega = \Omega$、$S[a]=a$、$T[a]=a$ 等线性约束，将 $|G|^2$ 个未知量压缩至 $S, T$ 轨道维数。随后 `modular.rs` 对每个素数 $p \equiv 1 \pmod n$，在全部 $\varphi(n)$ 个嵌入 $\zeta_n \mapsto \omega$ 下分别用 $\mathbb{F}_p$ 上的 Buchberger 算法计算首一约化 Gröbner 基；只有各嵌入的首项单项式一致时才采用该素数，再通过 Vandermonde 求逆将系数插值回幂基 $1, \zeta, \dots, \zeta^{\varphi(n)-1}$，跨素数做 CRT 合并并提升为有理数，绝不单独提升某一个嵌入。进入精确核验后，只有再加一个素数时提升结果保持不变，且在 $\mathbb{Q}(\zeta_n)$ 上每个生成元对候选基约化为零、候选基的全部 S-polynomial 约化为零，求解器才接受该候选——结合首项单项式与模像一致，由 Arnold 判据（*J. Symbolic Comput.* 35, 2003）直接保证两个理想相等（无需另行计算反向包含）；若没有候选通过，则退回 $\mathbb{Q}(\zeta_n)$ 上的精确 Buchberger 算法，运行结果会如实注明每个基出自哪条路线。

得到精确理想后，`decompose.rs` 与 `factor.rs` 把解簇不断拆分，直到每一块都被**证明**是素的。拆分依靠 $\mathbb{Q}(\zeta_n)$ 上的因式分解（$\mathbb{Q}$ 上用 Zassenhaus，分圆扩张用 Trager 范数法，多元用 Kronecker 代换），作用于可分解的基元素、零维时分离线性型的极小多项式，以及正维时线性型在自由未知量上的特征多项式。素性由四种证书之一确立：商环是域 $K[t]/(m)$ 且 $m$ 不可约；该块是多项式映射的图（此时同时给出参数化）；商环在自由未知量上自由、秩为 $D$，且某个有理纤维是单个约化的 $D$ 次闭点；或者特征多项式不可约。最后对整个覆盖执行精确核验：每条方程在每一块上均约化为零，且输入方程加上每一块各一条 Rabinowitsch 型方程生成单位理想，从而严格保证没有解落在各块之外。

```text
$ weylc run family.weyl        # solve for a such that  T[a] = a   modulo G   for G = ℤ₂
solve for a on G = ℤ₂: 4 unknowns, 3 after linear elimination
  0 solution(s) in 0 orbit(s) modulo G; 1 further irreducible component(s) are not points over Q(ζ); the decomposition is complete and verified
    component (orbit 0): irreducible family of dimension 3, degree 1; polynomial parametrization by 3 parameter(s); mapped to itself by 2 acting elements, each fixing it point by point
warning[W0376]: on ℤ₂ the solutions of `solve for a` include a continuous family of dimension 3
```

每个分量给出维数、次数，以及点坐标、极小多项式（落在 $\mathbb{Q}(\zeta_n)$ 之外的共轭点）、参数化，或在自由未知量上的叶数。声明 `modulo K` 时，分量按轨道归类，并报告各自的稳定子以及稳定子是否逐点固定该分量。

`modulo K` 以 $K$ 的元素作共轭作用；一般有限线性作用用生成元写出：`modulo ⟨G, a ↦ ζ₄·a⟩`。生成元或为群名/已声明的子群名（其全部元素的共轭），或为映射 `a ↦ c·t`：$t$ 是关于未知量线性的带状项（`S[a]`、`T[a]`、`a A[K]` 等），$c$ 是单位根前缀（`−`、`i`、`ζₙ`、`ζₙ^k` 及其乘积）。方程在 $\mathbb{Q}(\zeta_n)$ 上求解，$n$ 取群指数与各前缀阶的 lcm，至多 1024；作用群取生成元的闭包，至多 1024 个变换。每个生成元须把每条方程映入方程的线性张成，否则（或像不是关于未知量线性的）报 `E0375`。诱导作用的阶 |稳定子|/|核| 按互异变换计数。

::: warning `solve` 的局限
只有拿到证书的块才称为不可约。若没有拿到——在尝试过的坐标系中商环都不自由（混合维数或有嵌入分量，且没有可分解的基元素），或因式分解超出规模上限（Kronecker 像次数超过 2048、一元因子多于 16 个）——该块会连同原因标为“未证明不可约”，结果中如实注明。正维族的描述是 Gröbner 基加叶数；有理参数化只对多项式映射的图给出。若整个方程组的 Gröbner 基超出上限，求解器退回按支撑分块的拟设，结果标为**不完备搜索**。
:::

::: warning `modulo G` 的轨道划分原则
Weyl **绝不**预先把未知量限制到不变子空间 $V^G$。在 $D(S_3)$ 中，三个共轭的 $\mathbb{Z}_2$ 子群 $\{1, s\}$、$\{1, sr\}$、$\{1, sr^2\}$ 组成一条长度为 3 的轨道：单个解并不是 $G$-不变量，而它们的平均也不满足幂等方程 $a^2 = a$。因此 `solve` 必须先求出完整解簇，再按群作用划分轨道。
:::

```bash
$ weylc theorem          # 以 Weyl 源码形式列出内置定理
theorem modular_relations:
  for all G : finite group
  claim  for all g, h ∈ G:  S[S[S[S[F[g, h]]]]] = F[g, h]
  claim  for all g, h ∈ G with g h = h g:  S[T[S[T[S[T[F[g, h]]]]]]] = S[S[F[g, h]]]
  prove automatically within 10 min
  falsify on G ∈ {Z₂, S₃, D₄, Q₈}
…
```

`ssb_boundary` 与 `twisted_boundary`（任意阿贝尔子群 $H$ 及其上任意 2-上闭链 $\mu$）已由 Lean 内核对全部有限群证明；`modular_relations_everywhere` 与 `boundary_is_the_vacuum` 是故意写错的命题，会在第一阶段被证伪。

## 对称性作用与表示类型

算符的类型是它在声明的对称群下的表示内容。这要求群作用在具体对象上，所以声明对称性时同时给出每个生成元在模式上的像：

```weyl
given  Λ : open chain of 2 sites
given  c↑, c↓ : fermion on vertices(Λ)
given  U : energy
given  t : small parameter
given  𝒢 : symmetry generated by P, S
       with P : (c↑_i, c↓_i) ↦ (c↑_{3−i}, c↓_{3−i}),
            S : (c↑_i, c↓_i) ↦ (c↓_i, − c↑_i)

define H ≔ U Σ_i c↑†_i c↑_i c↓†_i c↓_i − t Σ_i (c↑†_i c↑_{i+1} + c↓†_i c↓_{i+1} + h.c.)
claim  H : invariant under 𝒢
expand H_eff ≔ SW of H around H₀ to O(t⁵)
```

每个生成元把格点 `i` 上的模式元组映到仿射格点（`3−i`、`i+1` 等）上的线性组合元组；在映射前写 `antiunitary` 表示反线性生成元。`weyl-rep` 检查每个像保持反对易关系，把生成元闭包成有限群（至多 512 个元素；此处为 8 阶的 $\mathbb{Z}_2 \times \mathbb{Z}_4$，$S^2$ 是费米子宇称），并计算特征标表。

**不变性精确判定。** `claim H : invariant under 𝒢` 在有限簇上把每个生成元作用于 $H$ 并比较正规形。失败时，报错给出移动它的生成元、破坏对称的部分以及该部分所在的不可约表示。加入 Zeeman 项 $h \sum_i (n_{i\uparrow} - n_{i\downarrow})$ 后：

```text
error[E0520]: the operator is not invariant under `𝒢` (the part multiplying h): `S` moves it
   |
19 | claim  H : invariant under 𝒢
   | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^ symmetry-breaking part: c↑†_1 c↑_1 − c↓†_1 c↓_1 + c↑†_2 c↑_2 − c↓†_2 c↓_2
   = help: the breaking part transforms as … in χ(P)=1, χ(S)=-1; only the trivial component can appear
```

**有效哈密顿量写成不变基的组合。** Schrieffer–Wolff 展开之后，`weylc` 把出现的算符 Reynolds 投影到平凡 isotypic 分量，在 $\mathbb{Q}(i)$ 上构造不变算符基，逐阶以约化系数报告 $H_{\text{eff}}$。结果落在不变子空间之外是内核错误，而不是警告：

```text
$ weylc run examples/hubbard_dimer_sw.weyl
  reduced by 𝒢 (order 8), 7 invariant operators:
  expanded on orbit representatives of 𝒢 (largest operator stored: 8 terms)
    O4 = c↑†_1 c↓†_1 c↑_1 c↓_1 + c↑†_2 c↓†_2 c↑_2 c↓_2
    O5 = c↑†_1 c↓†_1 c↑_2 c↓_2 + c↑†_2 c↓†_2 c↑_1 c↓_1
    O6 = c↑†_1 c↓†_2 c↑_1 c↓_2 + c↓†_1 c↑†_2 c↓_1 c↑_2
    O7 = c↑†_1 c↓†_2 c↓_1 c↑_2 + c↓†_1 c↑†_2 c↑_1 c↓_2
    …
  t² · [−2 O4 − 2 O5 + 2 O6 − 2 O7]
  t⁴ · [8 O4 + 8 O5 − 8 O6 + 8 O7]
verdict [oracle.sw_spectrum]: Pass
```

$t^2$ 一行就是超交换 $J = 4t^2/U$；$t^4$ 一行是它的 $-4$ 倍。

**选择定则**用同一套环运算：

$$\langle \pi_1 | \mathcal{O}_{\pi_2} | \pi_3 \rangle \neq 0 \implies \mathbf{1} \subset \pi_1^* \otimes \pi_2 \otimes \pi_3.$$

Weyl 把它用于对称态中的期望值（[类型系统 §5.7](./type-theory#_5-7-选择定则-sel)），以及下文 Schrieffer–Wolff 展开的各阶；不同态之间的矩阵元不被化简。

::: warning 范围
群作用支持有限费米子簇（Schrieffer–Wolff 流水线）。展开之前，Weyl 由群在 $H_0$ 基态空间 $P_0$ 上的特征标给出耦合数的上界 $\dim \mathrm{End}_G(P_0) = |G|^{-1}\sum_g |\chi(g)|^2$；SU(2) 由 `given 𝒮 : spin rotations of (c↑, c↓)` 声明，并按自旋多重态细化这一计数。谱裁判比较 $\mathrm{Tr}\, g\,(\vec S^2)^m H^k$ 与 $H_{\text{eff}}$ 的同一迹，能级落在错误的不可约表示或多重态里会被拒绝。当群以带符号置换作用在模式上时，Schrieffer–Wolff 递推只存储轨道代表元（种子），仅在核验结果时展开；在 4 格点 Hubbard 环（|G| = 32）上展开到 8 阶，比完整展开快约 10 倍。微扰不必不变：只要 $H_0$ 不变、每个 $V_j$ 按一维表示 $\chi_j$ 变换（例如交错势在格点交换下为奇），$\prod_j V_j^{e_j}$ 这一阶就按 $\prod_j \chi_j^{e_j}$ 变换。种子带着这一分级，特征标不对的项根本不会生成。$P_0$ 上按 $\psi$ 变换的算符共有 $|G|^{-1}\sum_g \psi(g)^* |\chi(g)|^2$ 个；为零时，特征标为 $\psi$ 的各阶在 $P_0$ 上全部为零。`examples/staggered_dimer_sw.weyl` 会报告并核对这条选择定则。
:::

### 布里渊区函数的点群不可约表示

对晶体点群，同一套机制可以直接从源程序使用。全部 32 个晶体学点群都由整数矩阵表示：$m\bar{3}m$ 的子群是笛卡尔轴的带符号置换，六角与三角晶系（$6/mmm$ 的子群，含 `321`/`312`、`3m1`/`31m`、`-3m1`/`-31m`、`-6m2`/`-62m` 两种取向）取六角格基 $(\mathbf{a}_1, \mathbf{a}_2, \mathbf{c})$。特征标表用 Burnside–Dixon 方法算出，Mulliken 记号由特征标导出。形如

```weyl
define J(k) ≔ 2 t_J (cos(k_x a) − cos(k_y a))
claim  J : B₁g of 4/mmm
claim  J(k) = 0  on  k_x = ± k_y
```

的声明，通过用特征标表把函数投影到每个不可约表示上来判定；可以分类的函数是 $\cos(\mathbf{n}\cdot\mathbf{k}a)$ 与 $\sin(\mathbf{n}\cdot\mathbf{k}a)$ 的实系数和与积。若写成 `A₁g`，会报 `E0520` 并给出算得的表示；把函数体换成 `sin(k_x a) sin(k_y a)` 则得到 `B₂g`，节线从对角线移到坐标轴上。节点声明把函数精确限制到其轨迹上，轨迹可以是平面 `k_a = 0`、一对平面 `k_a = ± k_b`，或布里渊区边界面 `k_a = π/a`（也可写 `π`、`−π`、`± π`），即 $\mathbf{k}\cdot\mathbf{a}_a = \pi$：`sin(k_x a)` 在 `k_x = π/a` 上为零。`k_x = π/2` 这类内部平面报 `E0530`。

在时间反演不变动量附近，起作用的是小群 $G_{\mathbf{k}}$。`claim J : B₁g at M of 4/mmm` 先算出 $G_M$ 并在标准设定下命名，再展开 $J(\mathbf{k}_0 + \mathbf{q})$，按 $G_{\mathbf{k}}$ 分类。在 $X = (\tfrac12, 0, 0)$ 处小群是 $mmm$，$J$ 属于 `Ag`；写成 `B₁g at X` 会报 `` `J near X` transforms as Ag of mmm ``。

对六角与三角晶系，$\mathbf{n}$ 按六角格基读取，动量分量写作 `k_1`、`k_2`、`k_3`（或 `k₁`、`k₂`、`k₃`），`k_i a` $= \mathbf{k}\cdot\mathbf{a}_i$。笛卡尔 `k_y` 不是 $\mathbf{k}\cdot\mathbf{a}_2/a$，因此在该基下提到它的函数、能带或期望值被拒绝（`E0520`），而不是被误读。`cos(k_1 a)`、`cos(k_2 a)` 与 `cos(k_1 a + k_2 a)` 正是三角格的三个最近邻键；时间反演不变动量为 Γ、$M = (\tfrac12, 0, 0)$、$A = (0, 0, \tfrac12)$ 与 $L = (\tfrac12, 0, \tfrac12)$：

```weyl
define f(k) ≔ t (cos(k_1 a) + cos(k_2 a) + cos(k_1 a + k_2 a))
define g(k) ≔ t (sin(k_1 a) + sin(k_2 a) − sin(k_1 a + k_2 a))
claim  f : A₁g of 6/mmm
claim  g : B₁u of 6/mmm
claim  f : A₁g at A of 6/mmm
```

把 `g` 写成 `B₂u` 会报 `` `g` transforms as B1u of 6/mmm ``。Mulliken 记号对所有群按同一规则给出（主轴取 $z$；$E_1/E_2$ 由 $\chi(C_{2z})$ 决定；$g/u$ 与 $'/''$ 由 $\mathcal{P}$ 与 $\sigma_h$ 决定），特征标与所取的基无关。

### `weyl-topo` 中的 Lagrangian 代数与柱面基态简并度

对 $D(S_3)$，`weyl-topo` 穷举与四个子群共轭类 $K \le S_3$ 对应的全部 4 个 Lagrangian 代数 $\mathcal{A}(K) = \bigoplus_a n_a(K)\, a$，并精确验证 $\sum_a n_a(K)\, d_a = |S_3| = 6$ 及模不变性 $S \mathbf{n} = \mathbf{n}$、$T \mathbf{n} = \mathbf{n}$：

| 子群 $K \le S_3$ | Lagrangian 代数 $\mathcal{A}(K)$ | 总量子维数 $\sum n_a d_a$ | 同边界柱面 $\mathrm{GSD}(K, K) = \sum n_a^2$ |
| :--- | :--- | :---: | :---: |
| $\{e\}$（平凡子群） | $A \oplus B \oplus 2C$ | $1 + 1 + 2(2) = 6$ | $1^2 + 1^2 + 2^2 = 6$ |
| $\mathbb{Z}_2 = \{e, s\}$ | $A \oplus C \oplus D$ | $1 + 2 + 3 = 6$ | $1^2 + 1^2 + 1^2 = 3$ |
| $\mathbb{Z}_3 = \{e, r, r^2\}$ | $A \oplus B \oplus 2F$ | $1 + 1 + 2(2) = 6$ | $1^2 + 1^2 + 2^2 = 6$ |
| $S_3$（全群） | $A \oplus F \oplus D$ | $1 + 2 + 3 = 6$ | $1^2 + 1^2 + 1^2 = 3$ |

在 `weyl-topo` 内部，上述判定全部基于分圆域上的精确数据结构实现：

```rust
pub struct QuantumDouble {
    pub group: FinGroup,
    pub n: u32,                       // 取值在 Q(ζ_n) 中，n = exp(G)
    pub classes: Vec<Vec<u32>>,
    pub centralizers: Vec<Centralizer>,
    pub anyons: Vec<DoubleAnyon>,     // [C, R]：共轭类、中心化子表示、|C| · dim R
    pub s: Vec<Vec<Cyclotomic>>,
    pub t: Vec<Cyclotomic>,
    // …
}

impl QuantumDouble {
    pub fn lagrangian_algebras(&self) -> Result<Vec<LagrangianAlgebra>, String>;
    pub fn cylinder_degeneracy(&self, k: &[u32], k_prime: &[u32]) -> u64;
}
```

由于 `weyl-topo` 直接从群特征标与中心化子导出 `s` 与 `t`，每条 `claim ∂Λ condenses 𝒜(K)` 与编织自洽性检查都能在编译期以 `Exact` 溯源完成。

