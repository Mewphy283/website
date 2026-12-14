---
title: "LLMs Can Change Cost, Never Results: Optimization and Scheduling in Weyl"
description: How weyl-mcp and weylc mcp place an LLM in an untrusted yet auditable scheduling role using a least-privilege tool surface, budget guards, deterministic telemetry, hash-chained replay, and scheduler comparisons.
date: 2026-12-15
---

In Weyl, an LLM is neither a privileged component inside the compiler nor part of the algebraic kernel. It connects through MCP (Model Context Protocol) to a budget-bounded sandbox where it can inspect the derivation graph and telemetry, submit scheduling plans, propose SIR rewrites, and invoke Lean proof steps—but it has no write interface to any coefficient matrix, term stream, or KIR accumulator. A line that comes up often in the implementation is:

> A scheduler can change cost, never results.

A scheduler can decide which order to compute first, how many prime fields to use, how to shard clusters, what ring size to run ED on, or when to retry and give up, but it cannot alter the series and estimates that the oracles ultimately accept and publish. This post documents how that principle is realized in `weyl/`; for exact verification of operator rewrites themselves, see the [previous blog post](/en/blog/verified-egraph-rewriting).

## Trust Boundary

Many "LLM-assisted compilers" let the model write code directly, edit coefficients, or pick simplified expressions. Weyl starts by drawing a line around what the scheduler cannot touch, and only then decides what it may tune. The MCP tool surface exposes only statistics queries, schedule submissions, SIR rewrite proposals, and Lean proof tools—there are no write endpoints for KIR term streams, $\mathbb{F}_p$ accumulators, or rational coefficients [4]. The natural-language `rationale` field attached to an action is written to the audit log for human readers only; the compiler never parses it to make decisions. Every session is also bound to a fixed `graph_id` (the source filename plus a SHA-256 prefix of the source text): all actions must target that same graph, and every pass and parameter in a plan must first pass schema validation and typed deserialization.

The de Bruijn criterion [1] in proof assistants follows the same idea: keep the trusted core small and deterministic, while leaving search, heuristics, and models outside the trust boundary so that the kernel and oracles re-check whatever they produce.

## Tool Surface

`weyl-mcp` is a pure library crate defining `weyl.action/v1`, `weyl.telemetry/v1`, session budgets, and the append-only replay log. The actual server process is `weylc mcp <file>`, which hands validated actions to `weylc`'s internal `McpSession` and Pass Manager. The transport layer is built on `rmcp` and `tokio`, supporting stdio and async read/write streams.

There are seven core tools:

| Tool | Direction | Role |
| --- | --- | --- |
| `weyl.graph.inspect` | Read-only | Inspect `DeriveGraph` nodes, states, error tags, and oracle verdicts; optionally return current SIR templates |
| `weyl.ir.stats` | Read-only | Read SIR/KIR statistics, executed node records, current template count, and cost |
| `weyl.passes.list` | Read-only | List passes available in the current session along with their parameter JSON Schemas |
| `weyl.run.telemetry` | Read-only | Read the telemetry record stream for a run, with optional filtering by node |
| `weyl.budget.status` | Read-only | Query remaining CPU hours, wall-clock time, memory, disk, and action count |
| `weyl.schedule.submit` | Schedule proposal | Submit a `schedule.submit` action to execute a pass parameter plan |
| `weyl.rewrite.propose` | Rewrite proposal | Submit a complete candidate SIR model; replaces the current templates only after exact equivalence verification passes |

In addition, there are proof tools—`lean_goal_state`, `lean_apply_tactic`, `lean_search_lemma`, and `lean_check`—which are logged as `lean.tool` actions. The Lean kernel decides whether a proof holds, while sharing the same budget, logging, and replay machinery as scheduling actions.

Which passes a session exposes depends on the input type and enabled compilation features. A `.weyl` program exposes pCUT, cluster evaluation, dlog-Padé, free-fermion, ED, SW expansion/observables/spectrum oracles, and gating nodes; IBP inputs expose `ibp.reduce` and `ibp.optimize`; TIR kernel arrays expose `aot.optimize`; neural workloads expose `neural.evaluate`. Every pass in a plan must be a node that exists in the current graph (with MLIR enabled, `aot.optimize` is handled as a special terminal step), and the same node cannot appear twice in one plan.

Note that for `.weyl` derivation graphs, entries in a `schedule.submit` plan are parameter overrides rather than "run only the listed nodes." The entire derivation graph still executes in topological order, with unlisted nodes (such as `oracle.ed`) using the default parameters from the source program. Integration tests explicitly cover this constraint: a plan can change `cluster.eval`'s order, prime count, sharding strategy, and memory cap, but it cannot make the kernel accept a $\Delta n$ selection rule or `energy_quantum` parameter inconsistent with the model.

## Pre-Execution Budget Checks

`SessionBudget` defaults to 1 CPU hour, 15 minutes of wall-clock time, 16 GB of memory, 64 actions, and 64 GB of disk. Each action can also request a smaller per-action cap via `ActionBudget`. Before execution begins, the admission function `admit` validates the action schema and `kind` rules (for example, `schedule.submit` must have at least one plan step, `rewrite.propose` must carry no plan, and `lean.tool` must have exactly one step), verifies that `graph` matches the current session's graph, checks that the requested CPU, wall-clock, and memory limits do not exceed the remaining session quota, checks that session disk usage has not reached its cap, and confirms that the action count is not exhausted.

Rejections happen before execution—the compiler never runs an action first and bills it afterward. Once an action finishes, `record` charges actual wall-clock and process CPU time (falling back conservatively to core count times wall-clock time when process CPU time is unavailable), writes the entry to the log, and increments the action counter. The LLM can call `weyl.budget.status` at any point to inspect remaining headroom and decide whether to lower the expansion order or shrink the ED size, rather than waiting for the entire run to fail on a limit.

## Four Classes of Optimization Tasks

All four classes of optimization tasks share the `weyl.action/v1` outer envelope with fields `schema`, `kind`, `graph`, `plan`, `rationale`, and `budget`.

The first class is derivation scheduling. For `.weyl` models, pass parameters constitute the entire space the LLM can touch: expansion-order pacing, `cluster.eval` settings (`order`, `alt_order`, `primes`, `shard`, `threads`), and oracle parameters such as `size_l` and ray configurations. Every parameter is validated key-by-key against its pass's JSON Schema and deserialized into a strongly typed struct; unknown keys, wrong types, or out-of-range enum values are rejected outright. A plan may ask for larger rings, more primes, or more aggressive sharding, but whether the result passes is still decided by the free-fermion or ED oracle, and any unspecified parameter falls back to the graph's defaults.

The second class is IBP pivot optimization. `ibp.optimize` accepts 1 to 32 candidate pivot plans, an objective (`operations`, `fill`, or `coefficient_bits`), and a total operation budget. The kernel runs each candidate in turn, records its measured cost, and selects the lowest-cost plan within budget. Failed candidates are still billed for their allocated operation quota so that infeasible plans cannot be used to dodge accounting.

The third class is native compiler plan search. With the `mlir` feature enabled, `aot.optimize` takes candidate compilation options, an explicit numerical benchmark workload, an optimization objective (execution time, compile time, artifact size, or kernel memory), repetition counts, and resource caps, then measures compile and execution times in a supervised worker process to pick the best plan. The LLM supplies only candidate options and benchmark workloads; valid code transformations remain under the compiler's control. The winning plan is recorded in both the result and the replay log, so subsequent replays recompile directly using the chosen plan without repeating the timing search that depends on live machine load.

The fourth class is neural estimation and gating. In `neural.evaluate`, both the runtime policy and confidence gates are fixed in the session input; the LLM can only adjust the submission order of configuration indices to evaluate. Results that pass gating retain their epistemic provenance tags, while rejections and fallbacks follow the fixed policy.

## Deterministic Telemetry Feedback

To operate in a closed loop, the LLM needs to know what happened in the previous step. `weyl.run.telemetry` returns structured `TelemetryRecord` entries containing node names, statuses, and error tags; SIR/KIR statistics (IR layer, peak term count, peak bytes, spilled bytes, and cluster count); wall-clock and normalized timings; oracle summaries (verdict, observable, residual slope, expected slope, first failing order, ED sector and precision, and failure counterexamples); and a `hints` list.

Every entry in `hints` is generated by deterministic compiler or oracle rules, never by the LLM—for example, `deadline reached: series complete through order 4 of 6`, `require Box{x:6} known to ... (declared ..., computed ...)`, per-ray fitted slopes, expected slopes, and concrete residual points on ED failure, or the reason and fallback action when a gate is violated. The model can use these signals to revise its next plan. Hints carry no write capability and mutate no algebraic objects.

## Exact Verification for Rewrite Proposals

`rewrite.propose` is the only interface that can modify symbolic templates, but its scope is restricted to the SIR layer and the kernel does not trust the proposer. A candidate model is passed to `verify_sir_equivalence`, which independently computes exact normal forms to confirm that the operator before and after rewriting is identical, while also checking that geometry, topology, fermion model definitions, Hermiticity, support sites, Pauli grading, and $\Delta Q$ selection rules are all preserved.

On failure, it returns a structured `counterexample` identifying which canonical word has a mismatched real or imaginary coefficient, or which type invariant was broken. This forms a small CEGAR loop [2]: the proposer can adjust its next attempt against an exact counterexample, and a rejected proposal leaves the current templates untouched. For local operator equality saturation (built on `egg` [3]) and verification details, see the [previous blog post](/en/blog/verified-egraph-rewriting).

## Offline Replay

An LLM's sampling temperature, model version, and network state should never be prerequisites for reproducing a physics result. `weylc mcp --log run.jsonl` writes an append-only JSONL log (opened with `create_new` so existing logs are never overwritten). The first line is a `ReplayHeader` storing the full source program, `source_sha256`, and initial session budget; each subsequent line records one action with a monotonically increasing sequence number, an audit-only `unix_ms` timestamp, the action envelope, an optional candidate SIR, `run_id`, and a digest of the result document. `input_sha256` chains together the source digest, previous result digest, current action, and candidate rewrite into a hash chain.

Timestamps and timings are recorded only and never enter computation; the result of each action is determined solely by the source program, prior state, and the action itself. In an offline environment with no LLM present, `weylc replay run.jsonl` reconstructs the same `McpSession`, checks the source hash and sequence continuity in order, verifies the `input_sha256` hash chain step by step, re-executes each action, and compares the canonicalized result digest against `result_sha256` and `run_id` in the log, exiting with an error on any mismatch. Replay relaxes wall-clock and CPU-time budgets while keeping action-count and memory constraints in place: it verifies that the results can be reconstructed from the log rather than replicating the original machine's timing behavior.

## Regression Testing with Scheduler Comparisons

`weylc sched-eval` feeds the same task (single-variable target expansion order, multi-parameter total order, and final ED ring size) to several scheduling policies, all driven through the exact same `McpSession::submit` path used by an LLM. Three policies are currently supported: `heuristic` is an LLM-free rule-based policy that steps up the order by 4 at a time, running ED on a small ring at each level and retrying once with ring size increased by 2 if rejected by the oracle before deciding whether to continue or stop; `random:<seed>` is a fixed-seed random policy that randomly picks orders, prime counts, sharding, thread counts, and ED ring sizes, requesting the target order directly roughly once every three plans; and `log:<path>` extracts `schedule.submit` actions from a `weylc mcp --log` recording to replay a recorded LLM session as a policy.

The evaluator measures not only runtime, but also whether the target order was reached, plan count, rejected actions, oracle rejections, and whether published documents (`series` and `estimates`) agree at the same order. The regression suite includes an overly aggressive LLM session: its first plan asks straight for the target order with an ED ring that is too short and gets rejected by the oracle; its second plan adds more primes and switches to sharding by cluster length, after which the result is published. The test verifies that its final `target_sha256` is identical to `heuristic` and two random seeds, even though each takes a different number of plans and incurs different oracle rejections. Whenever two policies publish different documents at the same order, `weylc sched-eval` exits non-zero; a policy that merely runs slower or fails to reach the target order is, by design, not treated as an incorrect result.

Including a random scheduler in regression testing is deliberate: it has no physical intuition and produces poor plans, yet at every accepted order the documents it publishes must still match the heuristic policy byte for byte.

## Summary

`weylc` embeds no model, and without an LLM it still runs through an offline heuristic path. When an LLM is attached, failed schedules, invalid rewrites, and oracle rejections are all billed, logged, and returned as structured feedback—allowing the model to iterate freely while the published series and estimates remain governed by the deterministic kernel and independent oracles.

## References

1. Henk Barendregt, Freek Wiedijk. *The Challenge of Computer Mathematics*. Philosophical Transactions of the Royal Society A 363(1835):2351–2375, 2005. [https://royalsocietypublishing.org/rsta/article/363/1835/2351/52142](https://royalsocietypublishing.org/rsta/article/363/1835/2351/52142).
2. Edmund Clarke, Orna Grumberg, Somesh Jha, Yuan Lu, Helmut Veith. *Counterexample-Guided Abstraction Refinement*. CAV 2000, LNCS 1855, pp. 154–169. DOI: [10.1007/10722167_15](https://doi.org/10.1007/10722167_15).
3. Max Willsey, Chandrakana Nandi, Yisu Remy Wang, Oliver Flatt, Zachary Tatlock, Pavel Panchekha. *egg: Fast and Extensible Equality Saturation*. POPL 2021, PACMPL 5(POPL):23. DOI: [10.1145/3434304](https://doi.org/10.1145/3434304).
4. Jerome H. Saltzer, Michael D. Schroeder. *The Protection of Information in Computer Systems*. Proceedings of the IEEE 63(9):1278–1308, 1975. DOI: [10.1109/PROC.1975.9939](https://doi.org/10.1109/PROC.1975.9939).
