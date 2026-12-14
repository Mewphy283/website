<script setup lang="ts">
import { computed } from 'vue'
import { useData } from 'vitepress'
import { data as posts } from '../data/blog.data'
import { useLocale } from '../composables/useLocale'

const { frontmatter } = useData()
const { pick, prefix, formatDate } = useLocale()

const localePosts = computed(() =>
  posts.filter((post) => post.url.startsWith(`${prefix.value}/blog/`)),
)
</script>

<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
    <div class="mb-8">
      <h1
        class="font-serif-display text-3xl sm:text-4xl font-semibold tracking-tight m-0 mb-2"
        style="color: var(--text-primary);"
      >
        {{ frontmatter.title }}
      </h1>
      <p class="text-sm m-0" style="color: var(--text-secondary);">
        {{ frontmatter.description }}
      </p>
    </div>

    <div
      v-if="localePosts.length"
      class="divide-y border-y"
      style="border-color: var(--border-subtle);"
    >
      <a
        v-for="post in localePosts"
        :key="post.url"
        :href="post.url"
        class="block py-5 no-underline"
        style="border-color: var(--border-subtle);"
      >
        <time
          v-if="post.date"
          :datetime="post.date"
          class="block font-mono-code text-xs uppercase tracking-wider mb-1.5"
          style="color: var(--text-muted);"
        >
          {{ formatDate(post.date) }}
        </time>
        <h2
          class="font-serif-display text-lg font-medium m-0 mb-1.5"
          style="color: var(--text-primary);"
        >
          {{ post.title }}
        </h2>
        <p
          v-if="post.description"
          class="text-sm leading-relaxed m-0"
          style="color: var(--text-secondary);"
        >
          {{ post.description }}
        </p>
      </a>
    </div>

    <div
      v-else
      class="rounded-lg border border-dashed px-6 py-12 text-center"
      style="border-color: var(--border-strong);"
    >
      <p
        class="font-serif-display text-lg font-medium m-0 mb-1.5"
        style="color: var(--text-primary);"
      >
        {{ pick({ zh: '暂无文章', en: 'No posts yet' }) }}
      </p>
      <p class="text-sm m-0" style="color: var(--text-muted);">
        {{
          pick({
            zh: '第一篇文章发布后会出现在这里。',
            en: 'The first post will appear here.',
          })
        }}
      </p>
    </div>
  </div>
</template>
