---
title: LLM 能改变成本，不能改变结果：Weyl 的优化与调度实践
description: 记录 weyl-mcp 与 weylc mcp 如何通过最小权限工具面、预算守卫、确定性遥测、哈希链重放和调度器对比，把 LLM 放进不可信但可审计的调度位置。
date: 2026-12-15
---

在 Weyl 里，LLM 不是编译器内部的特权组件，也不属于代数内核。它通过 MCP（Model Context Protocol）接入一个带预算限制的沙盒，可以观察推导图和遥测，提交调度计划、SIR 候选重写和 Lean 证明步骤，但拿不到任何修改系数矩阵、项流或 KIR 累加器的写接口。实现里经常提到的一句话是：

> A scheduler can change cost, never results.

调度器可以决定先算哪一阶、用几个素数域、怎样切分团簇、在多大的环上跑 ED，或者什么时候重试和放弃，但它不能改变 oracle 最终接受并发布的级数和估计值。本文记录这条原则在 `weyl/` 里的具体落地，算符重写本身的精确核验见[上一篇博客](/zh/blog/verified-egraph-rewriting)。

## 信任边界

不少“LLM 辅助编译器”让模型直接写代码、改系数或挑选化简结果。Weyl 先划定调度器碰不到的东西，再决定它能调什么。MCP 工具面只开放读取统计、提交调度计划、提议 SIR 重写和调用 Lean 证明工具，没有写 KIR 项流、$\mathbb{F}_p$ 累加器或有理数系数的接口 [4]。动作里附带的自然语言字段 `rationale` 只写入审计日志给人看，编译器不会解析它来做任何决策。每个会话还绑定一个固定的 `graph_id`（源文件名加上源文本 SHA-256 前缀），所有动作必须指向同一张图，计划里的每个 pass 和参数都要先过 schema 和类型化反序列化检查。

证明助手领域的 de Bruijn 准则 [1] 也是这个思路：可信核心保持小而确定，外围的搜索、启发式和模型不必可信，它们给出的结果由内核和裁判重新核对。

## 工具面

`weyl-mcp` 是一个纯库 crate，定义 `weyl.action/v1`、`weyl.telemetry/v1`、会话预算和追加式重放日志。实际运行的服务进程是 `weylc mcp <file>`，它把通过校验的动作交给 `weylc` 内部的 `McpSession` 和 Pass Manager。传输层基于 `rmcp` 与 `tokio`，支持 stdio 和异步读写流。

核心工具一共有七个：

| 工具 | 方向 | 作用 |
| --- | --- | --- |
| `weyl.graph.inspect` | 只读 | 读取 `DeriveGraph` 的节点、状态、误差标签与 oracle 判决；可选返回当前 SIR 模板 |
| `weyl.ir.stats` | 只读 | 读取 SIR/KIR 统计、运行节点记录、当前模板数与代价 |
| `weyl.passes.list` | 只读 | 列出当前会话可用的 pass 及其参数 JSON Schema |
| `weyl.run.telemetry` | 只读 | 读取某次运行的遥测记录流，支持按节点过滤 |
| `weyl.budget.status` | 只读 | 查询剩余 CPU 时、墙钟时间、内存、磁盘与动作次数 |
| `weyl.schedule.submit` | 调度提案 | 提交 `schedule.submit` 动作，执行 pass 参数计划 |
| `weyl.rewrite.propose` | 重写提案 | 提交完整候选 SIR 模型，精确等价核验通过后才替换当前模板 |

此外还有 `lean_goal_state`、`lean_apply_tactic`、`lean_search_lemma` 和 `lean_check` 等证明工具，它们以 `lean.tool` 动作记入日志，由 Lean 内核裁定证明是否成立，和调度动作共用同一套预算、日志与重放机制。

会话暴露哪些 pass 取决于输入类型和编译特性。`.weyl` 程序暴露 pCUT、团簇计算、dlog-Padé、自由费米子、ED、SW 展开/观测量/谱 oracle 和门控节点；IBP 输入暴露 `ibp.reduce` 与 `ibp.optimize`；TIR 内核数组暴露 `aot.optimize`；神经工作负载暴露 `neural.evaluate`。计划里的 pass 必须是当前图中存在的节点（开启 MLIR 时 `aot.optimize` 作为特殊终端步骤处理），同一节点也不能在计划里出现两次。

需要注意，对 `.weyl` 推导图来说，`schedule.submit` 的计划条目只是参数覆盖，不是“只跑列出来的节点”。整张推导图还是会按拓扑顺序执行，未列出的节点（例如 `oracle.ed`）使用源程序里的默认参数。集成测试专门覆盖了这个约束，计划可以改变 `cluster.eval` 的阶数、素数个数、分片方式和内存上限，但不能让内核接受与模型不一致的 $\Delta n$ 选择定则或能量量子参数（`energy_quantum`）。

## 执行前的预算检查

会话预算 `SessionBudget` 默认限制为 1 CPU 小时、15 分钟墙钟时间、16 GB 内存、64 次动作和 64 GB 磁盘。每个动作还可以通过 `ActionBudget` 申请更小的单次额度。准入函数 `admit` 会在运行前逐项检查动作 schema 与 `kind` 是否合法（比如 `schedule.submit` 至少要有一个计划步骤，`rewrite.propose` 不能带计划，`lean.tool` 只能有一步），核对动作里的 `graph` 是否等于当前会话的图，检查动作申请的 CPU、墙钟和内存额度有没有超过会话剩余配额、会话磁盘是否已经触及上限，并确认动作次数还没有用完。

拒绝发生在运行之前，不会先跑起来再算账。动作执行完后，`record` 按实际墙钟和进程 CPU 耗时计费（拿不到进程 CPU 时间时按核心数乘墙钟保守估算），再写进日志并递增动作计数。LLM 随时可以通过 `weyl.budget.status` 看剩余额度，决定要不要降低阶数或缩小 ED 规模，不用等整次运行超限失败。

## 四类优化任务

四类优化任务共用 `weyl.action/v1` 的外层信封，字段为 `schema`、`kind`、`graph`、`plan`、`rationale` 和 `budget`。

第一类是推导调度。对 `.weyl` 模型，pass 参数就是 LLM 能动到的全部空间，包括展开阶数的推进节奏、`cluster.eval` 的 `order`、`alt_order`、`primes`、`shard`、`threads`，以及 oracle 的 `size_l` 和射线设置等。每个参数都会对照对应 pass 的 JSON Schema 逐键检查并反序列化成强类型结构，未知键、错误类型或越界的枚举值都会被直接拒绝。计划可以请求更大的环、更多的素数或更激进的分片，但结果能不能通过仍由自由费米子裁判或 ED 裁判决定，没指定的参数就按原图默认值跑。

第二类是 IBP 主元优化。`ibp.optimize` 接收 1 到 32 个候选主元计划、一个目标（`operations`、`fill` 或 `coefficient_bits`）以及总操作预算。内核依次跑各个候选并记录实测代价，在预算内选代价最小的那个。跑失败的候选同样按分给它的操作额度计费，避免用不可能完成的计划逃避扣费。

第三类是原生编译计划搜索。开启 `mlir` 特性后，`aot.optimize` 接收候选编译选项、显式数值测试负载（workload）、优化目标（执行时间、编译时间、产物大小或内核内存）、重复次数和资源上限，在受监督的 worker 进程里测量编译和执行耗时并挑出最优计划。LLM 给出的只是候选选项和基准负载，合法的代码变换仍归编译器掌握。选出来的计划会写入结果和重放日志，之后重放直接按选定计划重新编译，不再重复那段依赖机器实时负载的计时搜索。

第四类是神经估计与门控。在 `neural.evaluate` 中，运行时策略和置信度门控都固定在会话输入里，LLM 只能调整待评估构型索引的提交顺序。通过门控的结果会保留其认知来源标签，拒绝和回退也按固定策略走。

## 确定性的遥测反馈

LLM 在闭环里需要知道上一步发生了什么。`weyl.run.telemetry` 返回结构化的 `TelemetryRecord`，里面有节点名、状态和误差标签，有 SIR/KIR 统计（所处层、峰值项数、峰值字节、溢写字节和团簇数），有墙钟和归一化耗时，还有 oracle 摘要（判决、观测量、残差斜率、期望斜率、首个出错阶数、ED 扇区与精度以及失败时的反例）和 `hints` 列表。

其中 `hints` 全由编译器或裁判的确定性规则生成，不由 LLM 产生，例如 `deadline reached: series complete through order 4 of 6`、`require Box{x:6} known to ... (declared ..., computed ...)`，ED 失败时列出每条射线的拟合斜率、期望斜率和具体残差点，或者触发门控违反时的原因与回退动作。模型可以据此修改下一份计划。提示本身不带写权限，也不改变任何代数对象。

## 重写提案走精确核验

`rewrite.propose` 是唯一会改写符号模板的接口，但作用范围限在 SIR 层，且内核不信任提案来源。候选模型要经 `verify_sir_equivalence` 独立计算正规形，确认改写前后是同一个算符，同时检查几何、拓扑、费米子模型定义、厄米性、支撑格点、Pauli 分次和 $\Delta Q$ 选择定则这些类型信息有没有保持住。

失败时会返回结构化的 `counterexample`，指出哪个规范字的实部或虚部系数不符，或者破坏了哪条类型不变量。这构成了一个小型的 CEGAR 闭环 [2]，提案方能针对精确反例修改下一轮提案，被拒绝的提案不会改变当前模板。局部算符饱和搜索（基于 `egg` [3]）和核验细节见[上一篇博客](/zh/blog/verified-egraph-rewriting)。

## 离线重放

LLM 的采样温度、模型版本和网络状态都不应该成为复现物理结果的前提。`weylc mcp --log run.jsonl` 会以只追加模式写出 JSONL 日志（用 `create_new` 打开文件，不覆盖已有日志）。首行是 `ReplayHeader`，存有源程序全文、`source_sha256` 和初始会话预算；后面每个动作一行，记下递增序号、仅作审计的时间戳 `unix_ms`、动作信封、可选的候选 SIR、`run_id` 和结果文档摘要；`input_sha256` 把源文本摘要、上一条结果摘要、当前动作和候选重写串成一条哈希链。

时间戳和耗时只做记录，不进计算；每个动作的结果完全由源程序、之前的状态和当前动作本身决定。在没有 LLM 的离线环境里，`weylc replay run.jsonl` 会重建同一个 `McpSession`，按顺序校验源码哈希和序号连续性，逐步核对 `input_sha256` 哈希链，重新执行每个动作并计算规范化结果摘要，与日志里的 `result_sha256` 和 `run_id` 比对，任一步不匹配就报错退出。重放时会放宽墙钟和 CPU 时间额度，但动作数和内存约束仍保留，验证的是结果能从日志重建，而不是复刻当时机器上的计时过程。

## 用调度器对比做回归测试

`weylc sched-eval` 会把同一个任务（单变量展开目标阶数、多参数总阶数和最终 ED 环长）交给几种调度策略，全部通过和 LLM 一样的 `McpSession::submit` 路径驱动。目前有三种策略：`heuristic` 是无 LLM 的纯规则策略，按步长 4 逐级升高阶数，每一级先用小环跑 ED，被 oracle 拒绝就把环长加 2 重试一次，再决定继续或停止；`random:<seed>` 是固定种子的随机策略，随机选阶数、素数个数、分片、线程数和 ED 环长，大约每三次计划里有一次直接请求目标阶数；`log:<path>` 则从 `weylc mcp --log` 的记录里抽出 `schedule.submit` 动作，把录制好的 LLM 会话当作一条策略来重放。

评估器不仅看谁跑得快，还看能不能到目标阶数、计划数、被拒绝的动作数、oracle 拒绝次数，以及在相同阶数下发布的文档（`series` 和 `estimates`）一不一致。回归测试里专门构造了一个过于激进的 LLM 会话：第一份计划直接要目标阶数但 ED 环太短，被 oracle 拒绝；第二份计划加了素数并改用按团簇长度分片，随后发布结果。测试验证它和 `heuristic`、两个随机种子最终产出的 `target_sha256` 完全一致，同时各自经历的计划数和 oracle 拒绝次数不同。只要两个策略在同阶下发布了不同文档，`weylc sched-eval` 就以非零状态退出；某策略只是跑得慢或没到达目标阶数，按设计不算错误结果。

回归测试里放随机调度器，是因为它没有任何物理直觉，会给出很差的计划；即便如此，它在被接受的阶数上发布的文档也必须与启发式策略逐字节一致。

## 小结

`weylc` 不内嵌模型，没有 LLM 时仍可走离线启发式路径。接入 LLM 后，调度失败、重写错误和 oracle 拒绝都照常计费、写入日志并返回结构化反馈，因此模型可以反复试错，发布的级数和估计值仍由确定性内核和独立裁判决定。

## 参考文献

1. Henk Barendregt, Freek Wiedijk. *The Challenge of Computer Mathematics*. Philosophical Transactions of the Royal Society A 363(1835):2351–2375, 2005. [https://royalsocietypublishing.org/rsta/article/363/1835/2351/52142](https://royalsocietypublishing.org/rsta/article/363/1835/2351/52142).
2. Edmund Clarke, Orna Grumberg, Somesh Jha, Yuan Lu, Helmut Veith. *Counterexample-Guided Abstraction Refinement*. CAV 2000, LNCS 1855, pp. 154–169. DOI: [10.1007/10722167_15](https://doi.org/10.1007/10722167_15).
3. Max Willsey, Chandrakana Nandi, Yisu Remy Wang, Oliver Flatt, Zachary Tatlock, Pavel Panchekha. *egg: Fast and Extensible Equality Saturation*. POPL 2021, PACMPL 5(POPL):23. DOI: [10.1145/3434304](https://doi.org/10.1145/3434304).
4. Jerome H. Saltzer, Michael D. Schroeder. *The Protection of Information in Computer Systems*. Proceedings of the IEEE 63(9):1278–1308, 1975. DOI: [10.1109/PROC.1975.9939](https://doi.org/10.1109/PROC.1975.9939).
