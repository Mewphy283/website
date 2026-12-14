---
title: 在 Weyl 里用 E-Graph 做可验证的算符重写
description: 从 SIR 层的阶段排序问题出发，记录 weyl-egraph 如何结合 egg 等式饱和、独立正规形核验、反例反馈与弦图搜索。
date: 2026-12-15
---

在 Weyl 编译器里，代数正确性由确定性内核和独立裁判保证，LLM 与各类搜索器都不在可信计算基（TCB）内。`weyl-egraph` 是这套边界在算符重写上的实现。它在中层 SIR（符号模板 IR）上用等式饱和探索局部算符的等价形式，最终是否采用改写则由 `weyl-egraph::proof` 里的核验器决定。

本文记录这套实现的思路、理论依据与目前的能力边界，具体接口和代码细节见[等式饱和文档](/zh/docs/egraph-rewriting)。

## 为什么不用贪心化简

底层的 KIR 项流由 `weyl-canonical` 给出唯一规范字，追求吞吐和字节级确定性。往上到 SIR 层后，哈密顿量写成带有平移轨道、参数多项式系数和局部算符字的模板集合，同一个物理算符会有很多等价写法。同一格点上的 Pauli 因子可以合并并吸收相位，不同格点上的因子可以交换，平移轨道的代表元可以移动，同类项、零项和公因式也有多种整理方式。与此同时，不同下游后端在意的指标不一样，有的想压低局部支撑宽度，有的想减少模板数量。

按固定顺序做贪心改写很容易遇到阶段排序问题（phase-ordering problem）。先移动轨道再合并，和先合并再移动，最后得到的结果可能不同；某一步看起来把局部变短了，却可能挡住后面更大幅度的化简。靠人工反复调整 pass 顺序不仅繁琐，而且顺序写死后也很难判断还有没有更优的写法。

E-Graph 把重写得到的所有等价形式一起保存在数据结构里，搜索过程中不必在它们之间取舍。

## 同余闭包与等式饱和

E-Graph 把表达式分成若干等价类（e-class），每个等价类里有一组 e-node，e-node 的子节点指向等价类 ID 而不是具体子树。它靠并查集维护等价关系，靠同余闭包（congruence closure）保证只要对应子项等价，父项也自动等价。后者的经典高效实现来自 Downey、Sethi 和 Tarjan [4]。

等式饱和 [1] 在此基础上反复应用等式规则，把规则两侧对应的 e-class 单调合并（union），直到达到不动点或触发上限。旧表达不会被丢弃，所以图可以用多项式空间同时保存指数级多的等价形式。饱和完成后，提取器（extractor）再按给定的代价函数，从每个 e-class 里挑出一个代表元 [2]。

对 Weyl 来说这有两个好处。一是不需要预先决定规则顺序；二是提取出的表达式只作为候选，还要经过独立检查，所以 `egg` 引擎和启发式都可以留在 TCB 之外，选错了会在核验环节被拦下。这也是证明助手中常见的 de Bruijn 准则 [5]。

## SIR 层的等式饱和流水线

### 局部算符语言

`weyl-egraph` 用开启了 `deterministic` 特性的 `egg` [2] 做引擎，项语言定义在 `weyl/crates/weyl-egraph/src/egraph.rs`，核心 e-node 如下。

```rust
pub enum ENode {
    "word" = Word(Box<[Id]>),       // 有序 Pauli 因子乘积；空字代表单位算符
    "i" = I1(Id),                   // +i 乘以子类
    "neg" = I2(Id),                 // -1 乘以子类
    "neg-i" = I3(Id),               // -i 乘以子类
    "adj" = Adj(Id),                // 厄米伴随 x†
    "comm" = Comm([Id; 2]),         // 对易子 [a, b]
    "anticomm" = AntiComm([Id; 2]), // 反对易子 {a, b}
    "zero" = Zero,                  // 恒零算符
    Factor(Factor),                 // 单格点 Pauli 因子，例如 X@(0,0)[d]
}
```

这里处理的是格点上的 Pauli 字代数 [9]。同一格点上的因子满足 $X Y = i Z$、$X^2 = 1$ 等关系，不同格点上的因子可交换，整体相位落在 $\mathbb{Z}_4$ 里；伴随是对合反自同构，对易子和反对易子由乘法和加法定义。规则集一共 10 条，用 `pauli-mul`、`sort-disjoint`、`phase-flatten`、`phase-pull` 和 `word-flatten` 处理因子合并、异格点排序与相位展平，用 `adj-eval` 把伴随推到因子和乘积上，用 `comm-eval` 按反对易因子的奇偶个数判定对易子或反对易子是否为零，用 `bracket-sym` 和 `bracket-phase` 处理对易/反对易括号的对称性与双线性，最后由 `zero-absorb` 把含零子项吸收到 `Zero`。

规则里有两个容易无限膨胀的循环需要专门封住，分别是 $0 = 0 \cdot X$ 和 $1 = 1 \cdot 1$。如果不加限制，单轮饱和迭代就会不停长出新节点。当前实现把零等价类设为不透明，某项一旦被归为零，除 `zero-absorb` 外不再受其他规则展开；`word-flatten` 则只做单向化简，直接去掉单位因子，不把空字反向拆成新的单位乘积。这些边界都有饱和测试覆盖。

### 饱和与提取

饱和阶段用自定义的 `Composite` 搜索器定位带有 `Word` 或相位包装的等价类，再由 `PauliRule` 枚举可以合并的目标节点。同余闭包和调度循环由 `egg` 完成，我们只负责项语言、规则和代价函数。

提取阶段由 `WordCost` 决定偏好。它先区分零与非零，再依次比较未求值的伴随或括号数量、字长、因子序列的字典序以及整体相位。这样只有已经算成“相位 × Pauli 字”的项才会被优先选出，约简不了的括号不会被误当成普通有序字。如果一次处理的模板较多，提取器会对多个根节点做批量提取，候选足够多时走 GPU compute shader，没有可用设备或批量太小时回退到 CPU。测试会核对两种路径结果一致。

为保证字节级确定性，饱和过程不用墙钟超时，只限制迭代轮数和节点数上限（默认 64 轮、20,000 个节点），避免机器负载波动影响编译输出。引擎固定使用 `egg` 的确定性哈希和 `SimpleScheduler`，并记录每条实际触发的 `Applied` 轨迹；触及上限时如实保留 `truncated` 标志，不伪装成已经饱和到不动点。

### 模板级规范化

局部字饱和完成后，`SirRewriter::simplify` 继续做模板级整理。`phase-fold` 把实相位（目前是 $-1$）吸进精确参数多项式 `ParamPoly`，带有非实相位的候选则保持原模板；`orbit-shift` 把沿周期 $x$ 方向平移的模板归位到最小 $x$ 代表元；之后 `coeff-normal` 规范化系数表示，`merge-coeff` 与 `drop-zero` 合并相同局部算符的模板并删去恒零项。

候选模型只有通过可信核验器，且 `model_cost`（模板数加所有模板的局域因子总数）不高于原模型时才会被采纳，否则原样退回输入。`weylc run` 会在调度前对每个哈密顿量分段（原模型本身或各阶 pCUT 展开）跑一遍这套流程，并在 JSON 报告的 `pipeline.rewrites` 下记下证明。`dump-ir --emit sir` 和独立的 ED 裁判仍直接读取 HIR 下沉结果，不受这条优化路径影响。

## 独立核验器

搜索与验证分离是 `weyl-egraph` 最核心的约束。`weyl/crates/weyl-egraph/src/proof.rs` 里的 `verify_sir_equivalence` 不信任 e-graph 引擎，也不解析 LLM 给出的说明，而是直接对着改写前后的两个 `SirModel` 各自算出精确正规形。

具体做法是遍历每个模板，把局部 Pauli 因子乘开归约为规范字（同格点合并并累积相位，异格点按格点键排序），再以 `NormalKey` 为键累加，键里包含平移区域类、属于 $H_0$ 还是微扰 $V$、平移轴、bulk 排除信息以及开条带上的放置足迹。随后把每个规范字对应的系数展开成精确 `ParamPoly` 的实部和虚部，逐键检查改写前后线性组合之差是否恒为零。

这里全程用精确有理数多项式做等式检查，不用浮点残差，也不能拿 ED 一致性之类的数值裁判来替代。如果不匹配，核验器会返回结构化的 `NormalFormCounterexample`，指出出问题的区域、$H_0$/$V$ 分区、规范字、期望与实际的实/虚系数及差值。

除算符等价外，核验器还会检查几何、拓扑数据以及费米子 SW 模型定义是否在改写前后保持不变，核对每个输出模板的厄米或反厄米标记是否与局部字实际相位一致，并检查支撑格点、区域类、Pauli 分次、$\Delta Q$ 选择定则和严格表示标签是否逐一保留。

正规形键里的 `placement_footprint` 和 bulk 排除信息容易被忽略。对开条带上的 bulk 模板来说，某些同格点因子的抵消虽然不改变算符本身，却可能改变模板能合法放到哪些行上。把这些信息一起放进正规形键，可以挡住“算符相等但展开域变了”的伪改写。

另外，核验器对证明轨迹只检查规则名是否都来自 `KNOWN_RULES`，真正决定放行的是两个模型自身的正规形和类型标签。即使有人伪造一条看起来完整的 `ProofStep` 链，只要改写前后模型不等价，依然会被拒绝。

## LLM 候选改写与反例反馈

MCP 会话里的外部提案方（包括 LLM）可以通过 `weyl.rewrite.propose` 提交候选 SIR 模型。内核的处理路径只有一条，先把 JSON 反序列化为 `SirModel`，再交给 `SirRewriter::accept_candidate` 调 `verify_sir_equivalence` 核验。通过就替换当前模板并计入接受次数，不通过就保留原模板，返回拒绝原因和反例。

这相当于一个小型的 CEGAR 回路 [6]，提案方拿到反例后可以有针对性地改下一轮方案。格式合法但核验失败的提案不会修改会话状态，不过仍会记为一次动作并进入遥测；格式本身不合法的请求在入账前就被挡回。拒绝原因分为 `UnknownRule`、`NotEquivalent`、`TypeNotPreserved` 等，反例也用原模型空间里的规范字和系数来表达，而不是只报一句“验证失败”。

测试里覆盖了模板重排应当通过、删掉模板必须被拒绝并给出反例、采纳等价改写后后续物理结果不变等情况。
## 为什么选 `egg`，不把它当证明器

选型时我们评估过 `egglog` [3]，最后留在 `egg` 主要是因为工程需求和确定性约束。我们的匹配对象是变长的 `Word` 节点和相位包装，`egg` 允许写自定义 `Searcher`，`Composite` 搜索器能直接做这类结构判断；同时配合 `deterministic` 特性、固定上限和 `SimpleScheduler`，相同输入能稳定复现出相同的图、提取结果和轨迹。而且证明核验完全独立在 `weyl-egraph::proof` 里，以后即便换掉搜索引擎，可信边界也不需要扩大。

等式饱和是有界搜索，不是完备的定理证明器。默认配额下它可能停在 `truncated` 状态，漏掉部分等价写法。这只会少做一些优化，不影响正确性，因为任何被采纳的改写都要通过正规形检查。

## 弦图搜索里的 union-find 饱和

`weyl-egraph` 里还有处理弦图（string diagram）的 `diagram.rs`。它和上面带子项 hash-consing、同余闭包的 E-Graph 不是一回事，做的是整图粒度的 union-find 饱和搜索。

弦图在这里被表示为自由（编织）幺半范畴中的态射，线代表对象，节点代表生成态射，每一层由有序排列的节点和左右穿行的线组成。搜索只允许交换律（interchange law）和规则替换两类步骤，从等式两端同时向外扩展，按引导评分挑选待扩展的图，用并查集合并等价端点，并把每一步写进 justification 边。两端落入同一类时，沿 justification 森林回溯出证明，再交给 `Proof::proves` 逐步重放验证；重放失败则返回 `SearchFailure::Unverified`。

对于重复应用二元生成元的目标，`weylc diagram` 会先尝试直接归并排序，其余目标走 e-graph 搜索，并按图形几何启发式（层位移、股线直径、ATG 半周长）选择引导方式；传 `--egraph` 可以跳过直接构造，强制走搜索。这套做法的依据是幺半范畴的图形演算与弦图重写 [7,8]，交换和规则步骤都是范畴公理或用户声明的实例，合法性仍由重放检查保证。

## 小结

E-Graph 在 Weyl 里解决的是阶段排序问题：改写不再受固定 pass 顺序限制。搜索部分，无论是 `egg`、GPU 提取器还是 LLM，都不需要被信任，改写能否生效只取决于 `verify_sir_equivalence` 的正规形和类型检查。

## 参考文献

1. Ross Tate, Michael Stepp, Zachary Tatlock, Sorin Lerner. *Equality Saturation: A New Approach to Optimization*. POPL 2009. DOI: [10.1145/1480881.1480915](https://doi.org/10.1145/1480881.1480915). 扩展版见 *Logical Methods in Computer Science* 7(1:10), 2011.
2. Max Willsey, Chandrakana Nandi, Yisu Remy Wang, Oliver Flatt, Zachary Tatlock, Pavel Panchekha. *egg: Fast and Extensible Equality Saturation*. POPL 2021, PACMPL 5(POPL):23. DOI: [10.1145/3434304](https://doi.org/10.1145/3434304).
3. Yihong Zhang et al. *Better Together: Unifying Datalog and Equality Saturation*. PLDI 2023, PACMPL 7(PLDI):111. DOI: [10.1145/3591239](https://doi.org/10.1145/3591239).
4. Peter J. Downey, Ravi Sethi, Robert Endre Tarjan. *Variations on the Common Subexpression Problem*. Journal of the ACM 27(4):758–771, 1980. DOI: [10.1145/322217.322228](https://doi.org/10.1145/322217.322228).
5. Henk Barendregt, Freek Wiedijk. *The Challenge of Computer Mathematics*. Philosophical Transactions of the Royal Society A 363(1835):2351–2375, 2005. [https://royalsocietypublishing.org/rsta/article/363/1835/2351/52142](https://royalsocietypublishing.org/rsta/article/363/1835/2351/52142).
6. Edmund Clarke, Orna Grumberg, Somesh Jha, Yuan Lu, Helmut Veith. *Counterexample-Guided Abstraction Refinement*. CAV 2000, LNCS 1855, pp. 154–169. DOI: [10.1007/10722167_15](https://doi.org/10.1007/10722167_15).
7. Peter Selinger. *A Survey of Graphical Languages for Monoidal Categories*. In *New Structures for Physics*, Lecture Notes in Physics 813, Springer, 2011, pp. 289–355. [arXiv:0908.3347](https://arxiv.org/abs/0908.3347).
8. Filippo Bonchi, Fabio Gadducci, Aleks Kissinger, Paweł Sobociński, Fabio Zanasi. *Rewriting modulo symmetric monoidal structure*. LICS 2016, pp. 1–10. DOI: [10.1145/2933575.2935316](https://doi.org/10.1145/2933575.2935316). [arXiv:1602.06771](https://arxiv.org/abs/1602.06771).
9. Michael A. Nielsen, Isaac L. Chuang. *Quantum Computation and Quantum Information*. Cambridge University Press, 2000.
