import { computed } from 'vue'
import { useData } from 'vitepress'

export type Locale = 'zh' | 'en'

export interface Bilingual<T = string> {
  zh: T
  en: T
}

export function useLocale() {
  const { lang } = useData()

  const locale = computed<Locale>(() =>
    lang.value.toLowerCase().startsWith('en') ? 'en' : 'zh',
  )

  const isZh = computed(() => locale.value === 'zh')
  const prefix = computed(() => `/${locale.value}`)

  const dateFormatter = computed(
    () =>
      new Intl.DateTimeFormat(isZh.value ? 'zh-CN' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }),
  )

  function formatDate(value: string | Date): string {
    const date = typeof value === 'string' ? new Date(value) : value
    return dateFormatter.value.format(date)
  }

  function pick<T>(pair: Bilingual<T>): T {
    return pair[locale.value]
  }

  function withBaseLocale(path: string): string {
    const normalized = path.startsWith('/') ? path : `/${path}`
    return `${prefix.value}${normalized}`
  }

  return {
    locale,
    isZh,
    prefix,
    pick,
    formatDate,
    withBaseLocale,
  }
}
