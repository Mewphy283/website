<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import HeroPlayground from './HeroPlayground.vue'
import { useLocale } from '../composables/useLocale'

const { locale, pick, withBaseLocale } = useLocale()

const highlights = [
  {
    group: { zh: '物理', en: 'Physics' },
    items: [
      {
        title: { zh: '精确的对称性判定', en: 'Exact symmetry decisions' },
        desc: {
          zh: '算符的类型是它在对称群下的表示内容。不变性、选择定则与表示声明由 32 个晶体点群与自旋群 [R_spin ‖ R_space] 的特征标表精确判定，破坏对称的项按不可约表示报告。',
          en: 'An operator\'s type is its representation content. Invariance, selection rules and irrep claims are decided exactly from the character tables of the 32 crystallographic point groups and spin groups [R_spin ‖ R_space]; symmetry-breaking terms are reported by irrep.',
        },
        link: '/docs/representation-theory',
      },
      {
        title: { zh: '误差标签', en: 'Error tags' },
        desc: {
          zh: '精确值、截断级数（+ O(I)）与外推估计（± σ）在类型中分开。非精确的值出现在精确等式里会被拒绝，外推结果不会被当成解析解继续代入。',
          en: 'Exact values, truncated series (+ O(I)) and extrapolations (± σ) are distinct types. A non-exact value in an exact claim is rejected, so an extrapolation is never reused as a closed form.',
        },
        link: '/docs/error-lattice',
      },
      {
        title: { zh: '有理数上的微扰展开', en: 'Perturbation theory over ℚ' },
        desc: {
          zh: 'pCUT 与 Schrieffer–Wolff 展开以精确有理系数逐阶计算，由独立的精确对角化裁判核对，再以 dlog-Padé 外推。',
          en: 'pCUT and Schrieffer–Wolff expansions are computed order by order with exact rational coefficients, cross-checked by an independent exact-diagonalization oracle, then extrapolated with dlog-Padé.',
        },
        link: '/docs/pcut-perturbation',
      },
      {
        title: { zh: '拓扑序与组合子', en: 'Topological order and combinators' },
        desc: {
          zh: '量子双 D(G) 的任意子、Lagrangian 子群与凝聚由有限群数据计算。一行 gauge ℤ₂ 与手写的星算符、格面算符在正规形下验证相等。',
          en: 'Anyons of the quantum double D(G), Lagrangian subgroups and condensation are computed from finite-group data. A one-line gauge ℤ₂ is checked equal in normal form to the explicit star and plaquette Hamiltonian.',
        },
        link: '/docs/topological-order',
      },
      {
        title: { zh: '精确正规序与 IBP 约化', en: 'Exact normal ordering and IBP' },
        desc: {
          zh: '费米子、玻色子、自旋与 ℤ_N 仲费米子在分圆域 ℚ(ζ) 上精确正规序；费曼积分的 Laporta 方程组在 ℚ 上精确消元，结果标注为 Exact。',
          en: 'Fermions, bosons, spins and ℤ_N parafermions are normal-ordered exactly over the cyclotomic field ℚ(ζ); Laporta systems for Feynman integrals are eliminated exactly over ℚ and tagged Exact.',
        },
        link: '/docs/bootstrap-ibp',
      },
    ],
  },
  {
    group: { zh: '编译器', en: 'Compiler' },
    items: [
      {
        title: { zh: '四层中间表示', en: 'Four IRs' },
        desc: {
          zh: 'HIR → SIR → KIR → TIR。KIR 沿用 FORM 的扁平项流，系数在多个 63 位素数域上并行计算，再以 CRT 与有理重建恢复，中间不出现系数膨胀。',
          en: 'HIR → SIR → KIR → TIR. KIR follows FORM with flat term streams; coefficients run in parallel over several 63-bit prime fields and are recovered by CRT and rational reconstruction, with no intermediate swell.',
        },
        link: '/docs/four-layer-ir',
      },
      {
        title: { zh: '逐次核验的等式饱和', en: 'Checked equality saturation' },
        desc: {
          zh: '基于 egg 的 e-graph 在 SIR 上重写，每次重写都在精确正规形下核验，数值裁判不能代替。',
          en: 'An egg e-graph rewrites SIR, and every rewrite is verified in exact normal form; no numerical oracle can approve one.',
        },
        link: '/docs/egraph-rewriting',
      },
      {
        title: { zh: '受限的 LLM 调度', en: 'Bounded LLM scheduling' },
        desc: {
          zh: '通过 MCP 切换文件、查询待证条件并提交调度计划。Rust 内核计算系数，重放时可导出验证结果。',
          en: 'Use MCP to switch files, inspect obligations and schedule passes. The Rust kernel computes coefficients. Replay exports the verification results.',
        },
        link: '/docs/llm-pass',
      },
      {
        title: { zh: 'Lean 证明', en: 'Proofs in Lean' },
        desc: {
          zh: '含 for all 的命题翻译为 Lean 4 由内核检查。类型系统的 Exact 无干扰、算符定型、截断与保持性在 Lean 中对规则的模型证明。',
          en: 'Claims with for all are translated to Lean 4 and checked by its kernel. Exact non-interference, operator typing, truncation and preservation are proven in Lean for models of the typing rules.',
        },
        link: '/docs/lean-proving',
      },
      {
        title: { zh: 'CPU 与 GPU 计算', en: 'CPU and GPU execution' },
        desc: {
          zh: 'CPU 内核可用 Cranelift 即时编译或 MLIR 提前编译。GPU 计算可用 wgpu，张量收缩还可通过 TileLang 编译到 CUDA 或 ROCm。',
          en: 'Compile CPU kernels with Cranelift JIT or MLIR AOT. GPU workloads use wgpu, and TileLang can compile tensor contractions for CUDA or ROCm.',
        },
        link: '/docs/llvm-cranelift',
      },
    ],
  },
]
</script>

<template>
  <div>
    <section class="border-b" style="border-color: var(--border-subtle);">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-14 sm:pt-18 sm:pb-18">
        <div class="max-w-3xl mb-10">
          <h1
            class="font-serif-display text-4xl sm:text-5xl lg:text-[3.35rem] font-semibold tracking-tight leading-[1.12] m-0 mb-5"
            style="color: var(--text-primary);"
          >
            <template v-if="locale === 'zh'">
              面向理论物理的领域特定语言。
            </template>
            <template v-else>
              A domain-specific language for <em class="font-normal">theoretical physics</em>.
            </template>
          </h1>

          <p
            class="text-base sm:text-[17px] leading-relaxed max-w-2xl m-0 mb-7"
            style="color: var(--text-secondary);"
          >
            {{
              pick({
                zh: '类型即表示：算符的类型是它在对称群下的表示内容。用论文里的记号写格点模型、对称性与微扰展开，破坏对称、算错物理或漏掉余项时在编译期报错。',
                en: 'Types are representations: an operator\'s type is its content under the symmetry group. Write lattice models, symmetries, and perturbation series in paper notation; broken symmetry, wrong physics, and missing remainders fail at compile time.',
              })
            }}
          </p>

          <div class="flex flex-wrap items-center gap-3">
            <a
              :href="withBaseLocale('/docs/topological-order')"
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium no-underline transition-opacity hover:opacity-90"
              style="background-color: var(--accent); color: #faf9f6;"
            >
              <span>{{ pick({ zh: '阅读文档', en: 'Read the Docs' }) }}</span>
              <ArrowRight class="w-4 h-4" />
            </a>

            <a
              :href="withBaseLocale('/examples')"
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border text-sm font-medium no-underline transition-colors"
              style="background-color: var(--bg-card); border-color: var(--border-strong); color: var(--text-primary);"
            >
              <span>{{ pick({ zh: '浏览 4 个示例', en: 'Browse Examples' }) }}</span>
            </a>
          </div>
        </div>

        <HeroPlayground />
      </div>
    </section>

    <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 space-y-12">
      <div v-for="group in highlights" :key="group.group.en">
        <p
          class="text-xs font-medium uppercase tracking-wider m-0 mb-3"
          style="color: var(--text-secondary);"
        >
          {{ pick(group.group) }}
        </p>
        <div class="divide-y border-y" style="border-color: var(--border-subtle);">
          <a
            v-for="item in group.items"
            :key="item.title.en"
            :href="withBaseLocale(item.link)"
            class="group py-5 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-8 items-baseline no-underline"
            style="border-color: var(--border-subtle);"
          >
            <h2
              class="md:col-span-4 font-serif-display text-lg font-medium m-0 inline-flex items-baseline gap-1.5"
              style="color: var(--text-primary);"
            >
              {{ pick(item.title) }}
              <ArrowRight class="w-3.5 h-3.5 self-center opacity-0 transition-opacity group-hover:opacity-100" />
            </h2>
            <p class="md:col-span-8 text-sm leading-relaxed m-0" style="color: var(--text-secondary);">
              {{ pick(item.desc) }}
            </p>
          </a>
        </div>
      </div>
    </section>
  </div>
</template>
