<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { weylExamples } from '../data/examples'
import WeylCodeBlock from './WeylCodeBlock.vue'
import MathBlock from './MathBlock.vue'
import { useLocale } from '../composables/useLocale'

const { pick } = useLocale()

const selectedId = ref<string>(weylExamples[0].id)
const outputTab = ref(0)

const activeExample = computed(
  () => weylExamples.find((e) => e.id === selectedId.value) ?? weylExamples[0],
)

const outputs = computed(() => Object.entries(activeExample.value.outputs))

watch(selectedId, () => {
  outputTab.value = 0
})
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
    <div class="mb-8">
      <h1
        class="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight m-0 mb-2"
        style="color: var(--text-primary);"
      >
        {{ pick({ zh: '示例', en: 'Examples' }) }}
      </h1>
      <p class="text-sm m-0" style="color: var(--text-secondary);">
        {{
          pick({
            zh: '取自 weyl/examples/ 的真实程序与 weylc 实际输出。',
            en: 'Real programs from weyl/examples/ paired with actual weylc outputs.',
          })
        }}
      </p>
    </div>

    <!-- Clean file tab bar -->
    <div
      class="flex flex-wrap items-center gap-1 border-b mb-7"
      style="border-color: var(--border-subtle);"
    >
      <button
        v-for="item in weylExamples"
        :key="item.id"
        type="button"
        class="px-3.5 py-2.5 text-xs font-mono-code transition-colors cursor-pointer border-b-2 -mb-px"
        :style="
          selectedId === item.id
            ? 'border-color: var(--accent); color: var(--accent); font-weight: 600;'
            : 'border-color: transparent; color: var(--text-muted);'
        "
        @click="selectedId = item.id"
      >
        {{ item.filename.replace('examples/', '') }}
      </button>
    </div>

    <!-- Concise description + equation -->
    <div class="max-w-3xl space-y-3 mb-7">
      <h2 class="font-serif-display text-2xl font-semibold m-0" style="color: var(--text-primary);">
        {{ pick(activeExample.title) }}
      </h2>
      <p class="text-sm leading-relaxed m-0" style="color: var(--text-secondary);">
        {{ pick(activeExample.physicsSummary) }}
      </p>
      <div v-if="activeExample.hamiltonianTex" class="pt-1">
        <MathBlock :tex="activeExample.hamiltonianTex" display />
      </div>
    </div>

    <!-- Side-by-side source and real compiler output -->
    <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div class="xl:col-span-7">
        <WeylCodeBlock
          :code="activeExample.source"
          language="weyl"
          :filename="activeExample.filename"
        />
      </div>

      <div
        class="xl:col-span-5 rounded-lg border overflow-hidden"
        style="background-color: var(--bg-code); border-color: var(--border-subtle);"
      >
        <div
          class="flex items-center gap-1 px-2.5 py-2 border-b overflow-x-auto"
          style="background-color: var(--bg-code-header); border-color: var(--border-subtle);"
        >
          <button
            v-for="([command], index) in outputs"
            :key="command"
            type="button"
            class="px-2.5 py-1 rounded text-xs font-mono-code cursor-pointer whitespace-nowrap"
            :style="
              outputTab === index
                ? 'background-color: var(--bg-card); color: var(--text-primary);'
                : 'color: var(--text-muted);'
            "
            @click="outputTab = index"
          >
            {{ command }}
          </button>
        </div>

        <div class="p-3">
          <WeylCodeBlock
            :code="outputs[outputTab][1]"
            language="terminal"
            :show-line-numbers="false"
            compact
            class="border-0! bg-transparent!"
          />
        </div>
      </div>
    </div>
  </div>
</template>
