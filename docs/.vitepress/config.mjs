import { defineConfig } from 'vitepress'
import { fillProduct, product } from './product.mjs'

// The path the site is served from. Set DOCS_BASE to an empty value for a domain root.
const base = `${process.env.DOCS_BASE ?? '/hotel-desk'}/`.replace(/\/+$/, '/')

export default defineConfig({
  title: `${product.name} Docs`,
  description: `Developer documentation for ${product.name}, a hotel management system.`,
  lang: 'en',
  base,
  cleanUrls: true,
  lastUpdated: true,
  srcExclude: ['README.md'],

  vite: {
    plugins: [
      {
        name: 'product-name',
        enforce: 'pre',
        transform(code, id) {
          if (id.endsWith('.md')) return fillProduct(code)
        },
      },
    ],
  },

  themeConfig: {
    nav: [
      { text: 'Guide', link: '/guide/introduction', activeMatch: '/guide/' },
      { text: 'Concepts', link: '/concepts/hotels', activeMatch: '/concepts/' },
      { text: 'Contributing', link: '/contributing/documentation', activeMatch: '/contributing/' },
    ],
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Introduction', link: '/guide/introduction' },
          { text: 'Getting started', link: '/guide/getting-started' },
          { text: 'Build status', link: '/guide/status' },
        ],
      },
      {
        text: 'Concepts',
        items: [
          { text: 'Hotels and currency', link: '/concepts/hotels' },
          { text: 'Roles and usernames', link: '/concepts/access' },
        ],
      },
      {
        text: 'Contributing',
        items: [
          { text: 'Edit this site', link: '/contributing/documentation' },
          { text: 'Secrets and data', link: '/contributing/secrets' },
        ],
      },
    ],
    outline: [2, 3],
    socialLinks: [{ icon: 'github', link: product.repo }],
    editLink: {
      pattern: `${product.repo}/edit/main/docs/:path`,
      text: 'Edit this page on GitHub',
    },
    search: {
      provider: 'local',
      options: {
        _render: (src, env, md) => md.render(fillProduct(src), env),
      },
    },
  },
})
