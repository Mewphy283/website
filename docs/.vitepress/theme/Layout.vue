<script setup lang="ts">
import DefaultTheme from 'vitepress/theme'
import { useData } from 'vitepress'
import { watch } from 'vue'
import { useLocale } from './composables/useLocale'

const { Layout } = DefaultTheme
const { frontmatter, page } = useData()
const { pick } = useLocale()

watch(
  () => page.value.relativePath,
  (_, __, onCleanup) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const content = document.querySelector('#VPContent > .VPPage, #VPContent .VPDoc .content-container')
    const transition = content?.animate(
      [
        { opacity: 0, transform: location.hash ? 'none' : 'translateY(10px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 220, easing: 'cubic-bezier(.2, .75, .25, 1)' },
    )
    onCleanup(() => transition?.cancel())
  },
  { flush: 'post' },
)
</script>

<template>
  <Layout>
    <template #doc-before>
      <header
        v-if="frontmatter.title && (frontmatter.group || frontmatter.date)"
        class="mb-7 pb-5 border-b"
        style="border-color: var(--border-subtle);"
      >
        <div
          v-if="frontmatter.group || frontmatter.status === 'draft'"
          class="font-mono-code text-xs uppercase tracking-wider mb-2"
          style="color: var(--accent);"
        >
          <template v-if="frontmatter.group">
            {{ frontmatter.group }}
            <span v-if="frontmatter.subgroup"> · {{ frontmatter.subgroup }}</span>
          </template>
          <span v-if="frontmatter.status === 'draft'" class="draft-badge">
            {{ pick({ zh: '设计稿', en: 'Draft' }) }}
          </span>
        </div>
        <h1
          class="font-serif-display text-3xl sm:text-[2.15rem] font-semibold tracking-tight leading-tight m-0 mb-2.5"
          style="color: var(--text-primary);"
        >
          {{ frontmatter.title }}
        </h1>
        <p
          v-if="frontmatter.description"
          class="text-[0.98rem] leading-relaxed m-0"
          style="color: var(--text-secondary);"
        >
          {{ frontmatter.description }}
        </p>
      </header>
    </template>
  </Layout>
</template>
