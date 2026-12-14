import { createContentLoader } from 'vitepress'

export interface BlogPost {
  url: string
  title: string
  description: string
  date: string
}

export declare const data: BlogPost[]

function toIsoDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return typeof value === 'string' ? value : ''
}

export default createContentLoader<BlogPost[]>(['en/blog/*.md', 'zh/blog/*.md'], {
  transform(raw) {
    return raw
      .filter(({ url }) => !url.endsWith('/'))
      .map(({ url, frontmatter }) => ({
        url,
        title: String(frontmatter.title ?? ''),
        description: String(frontmatter.description ?? ''),
        date: toIsoDate(frontmatter.date),
      }))
      .sort((a, b) => b.date.localeCompare(a.date))
  },
})
