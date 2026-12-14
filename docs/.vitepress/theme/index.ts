import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import Layout from './Layout.vue'
import HomePage from './components/HomePage.vue'
import DownloadPage from './components/DownloadPage.vue'
import ExamplesPage from './components/ExamplesPage.vue'
import BlogPage from './components/BlogPage.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component('HomePage', HomePage)
    app.component('DownloadPage', DownloadPage)
    app.component('ExamplesPage', ExamplesPage)
    app.component('BlogPage', BlogPage)
  },
} satisfies Theme
