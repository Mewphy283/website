import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type DefaultTheme, type HeadConfig } from 'vitepress'
import tailwindcss from '@tailwindcss/vite'
import { katex } from '@mdit/plugin-katex'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SITE_URL = 'https://www.weyl-lang.org'
let searchModule: string | undefined

const weylGrammar = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, './weyl.tmLanguage.json'), 'utf-8'),
)

const KATEX_MACROS: Record<string, string> = {
  '\\textsc': '\\mathrm{#1}',
  '\\ket': '\\left|#1\\right\\rangle',
  '\\bra': '\\left\\langle#1\\right|',
  '\\braket': '\\left\\langle#1\\right\\rangle',
  '\\Tr': '\\operatorname{Tr}',
}

interface DocMeta {
  slug: string
  title: string
  group: string
  order: number
  draft: boolean
}

function parseDocFrontmatter(raw: string, slug: string): DocMeta {
  const meta: DocMeta = { slug, title: slug, group: 'Documents', order: 99, draft: false }
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!match) return meta
  for (const line of match[1].split(/\r?\n/)) {
    const sep = line.indexOf(':')
    if (sep < 0) continue
    const key = line.slice(0, sep).trim()
    const val = line.slice(sep + 1).trim().replace(/^["']|["']$/g, '')
    if (key === 'title') meta.title = val
    else if (key === 'group') meta.group = val
    else if (key === 'order') meta.order = Number(val) || 99
    else if (key === 'status') meta.draft = val === 'draft'
  }
  return meta
}

function buildSidebar(
  dir: string,
  urlPrefix: string,
  draftLabel: string,
): DefaultTheme.SidebarItem[] {
  if (!fs.existsSync(dir)) return []
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'))
  const docs = files
    .map((file) => {
      const slug = file.replace(/\.md$/, '')
      const raw = fs.readFileSync(path.join(dir, file), 'utf-8')
      return parseDocFrontmatter(raw, slug)
    })
    .sort((a, b) => a.order - b.order)

  const groups = new Map<string, DocMeta[]>()
  for (const doc of docs) {
    if (!groups.has(doc.group)) groups.set(doc.group, [])
    groups.get(doc.group)!.push(doc)
  }

  return Array.from(groups.entries()).map(([groupTitle, items]) => ({
    text: groupTitle,
    collapsed: true,
    items: items.map((item) => ({
      text: item.draft
        ? `${item.title} <span class="draft-badge">${draftLabel}</span>`
        : item.title,
      link: `${urlPrefix}/${item.slug}`,
    })),
  }))
}

const enSidebar = buildSidebar(path.resolve(__dirname, '../en/docs'), '/en/docs', 'Draft')
const zhSidebar = buildSidebar(path.resolve(__dirname, '../zh/docs'), '/zh/docs', '设计稿')

export default defineConfig({
  lang: 'en-US',
  outDir: '../dist',
  cleanUrls: true,
  lastUpdated: false,
  sitemap: {
    hostname: SITE_URL,
  },

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:ital,wght@0,400;0,500;0,600;1,400&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&display=swap',
      },
    ],
    ['meta', { property: 'og:site_name', content: 'Weyl' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { name: 'twitter:card', content: 'summary' }],
  ],

  transformHead({ pageData, siteData }) {
    const head: HeadConfig[] = []
    if (searchModule && pageData.frontmatter.layout !== false) {
      head.push(['link', { rel: 'modulepreload', href: siteData.base + searchModule }])
    }
    const canonicalPath = pageData.relativePath
      .replace(/((^|\/)index)?\.md$/, '$2')
      .replace(/^\//, '')
    const canonicalUrl = `${SITE_URL}/${canonicalPath}`
    const title = pageData.title ? `${pageData.title} | Weyl` : 'Weyl'
    const description =
      pageData.description ||
      'Weyl is a declarative domain-specific language (DSL) and deterministic Rust compiler toolchain for theoretical condensed-matter physics derivations.'

    head.push(['link', { rel: 'canonical', href: canonicalUrl }])
    head.push(['meta', { property: 'og:url', content: canonicalUrl }])
    head.push(['meta', { property: 'og:title', content: title }])
    head.push(['meta', { property: 'og:description', content: description }])
    head.push(['meta', { name: 'twitter:title', content: title }])
    head.push(['meta', { name: 'twitter:description', content: description }])
    return head
  },

  locales: {
    en: {
      label: 'English',
      lang: 'en-US',
      link: '/en/',
      title: 'Weyl',
      description:
        'A declarative domain-specific language (DSL) and Rust compiler for derivations in theoretical condensed-matter physics. Values carry error tags, and results are checked by independent numerical or analytical oracles.',
      themeConfig: {
        nav: [
          { text: 'Overview', link: '/en/' },
          { text: 'Download', link: '/en/download' },
          { text: 'Examples', link: '/en/examples' },
          { text: 'Documents', link: '/en/docs/getting-started', activeMatch: '^/en/docs/' },
          { text: 'Blog', link: '/en/blog/', activeMatch: '^/en/blog/' },
        ],
        sidebar: {
          '/en/docs/': enSidebar,
        },
        outline: {
          level: [2, 3],
          label: 'On this page',
        },
        footer: {
          message: 'Weyl v0.1 · MIT License',
        },
      },
    },
    zh: {
      label: '简体中文',
      lang: 'zh-CN',
      link: '/zh/',
      title: 'Weyl',
      description:
        '面向理论凝聚态物理推导的声明式领域特定语言（DSL）与 Rust 编译器。数值携带误差标签，结果由独立的数值或解析裁判核验。',
      themeConfig: {
        nav: [
          { text: '概览', link: '/zh/' },
          { text: '下载', link: '/zh/download' },
          { text: '示例', link: '/zh/examples' },
          { text: '文档', link: '/zh/docs/getting-started', activeMatch: '^/zh/docs/' },
          { text: '博客', link: '/zh/blog/', activeMatch: '^/zh/blog/' },
        ],
        sidebar: {
          '/zh/docs/': zhSidebar,
        },
        outline: {
          level: [2, 3],
          label: '本页目录',
        },
        docFooter: {
          prev: '上一页',
          next: '下一页',
        },
        returnToTopLabel: '返回顶部',
        sidebarMenuLabel: '菜单',
        darkModeSwitchLabel: '外观',
        lightModeSwitchTitle: '切换到浅色模式',
        darkModeSwitchTitle: '切换到深色模式',
        skipToContentLabel: '跳转到内容',
        footer: {
          message: 'Weyl v0.1 · MIT 许可证',
        },
      },
    },
  },

  themeConfig: {
    siteTitle: 'Weyl',
    socialLinks: [{ icon: 'github', link: 'https://github.com/weyl-lang/weyl' }],
    search: {
      provider: 'local',
    },
  },

  markdown: {
    theme: {
      light: 'github-light',
      dark: 'github-dark',
    },
    languages: [weylGrammar],
    languageAlias: {
      mlir: 'c',
      terminal: 'shellsession',
    },
    config(md) {
      // CommonMark flanking rules prevent **...** from opening/closing when
      // adjacent to CJK characters and punctuation (e.g. **“...”**, **（...）**, **$\mathbb{Z}_2$...**).
      const CJK_CHAR_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/
      const CJK_PUNCT_RE = /[\u3000-\u303F\uFF00-\uFFEF\u2018-\u201F]/
      const origScanDelims = md.inline.State.prototype.scanDelims
      md.inline.State.prototype.scanDelims = function (start: number, canSplitWord: boolean) {
        const res = origScanDelims.call(this, start, canSplitWord)
        if (this.src.charCodeAt(start) !== 0x2a /* * */) return res
        const lastChar = start > 0 ? this.src[start - 1] : ' '
        const nextPos = start + res.length
        const nextChar = nextPos < this.posMax ? this.src[nextPos] : ' '
        if (!res.can_open && !/\s/.test(nextChar) && (CJK_CHAR_RE.test(lastChar) || CJK_PUNCT_RE.test(nextChar))) {
          res.can_open = true
        }
        if (!res.can_close && !/\s/.test(lastChar) && (CJK_CHAR_RE.test(nextChar) || CJK_PUNCT_RE.test(lastChar))) {
          res.can_close = true
        }
        return res
      }

      md.use(katex as any, {
        throwOnError: false,
        strict: false,
        macros: KATEX_MACROS,
      })
      for (const rule of ['math_inline', 'math_block'] as const) {
        const orig = md.renderer.rules[rule]
        if (orig) {
          md.renderer.rules[rule] = (...args) => {
            const out = orig(...args)
            return rule === 'math_block'
              ? `<div v-pre class="weyl-math-block">${out}</div>`
              : `<span v-pre>${out}</span>`
          }
        }
      }
    },
  },

  vite: {
    plugins: [
      tailwindcss() as any,
      {
        name: 'weyl-preload-search',
        apply: (_, env) => env.command === 'build' && !env.isSsrBuild,
        generateBundle(_, bundle) {
          for (const chunk of Object.values(bundle)) {
            if (chunk.type === 'chunk' && chunk.name === 'VPLocalSearchBox') {
              searchModule = chunk.fileName
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@theme': fileURLToPath(new URL('./theme', import.meta.url)),
      },
    },
  },
})
