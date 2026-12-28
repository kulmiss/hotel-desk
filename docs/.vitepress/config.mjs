import { defineConfig } from 'vitepress'
import { fillProduct, product } from './product.mjs'

export default defineConfig({
  title: `${product.name} Docs`,
  description: `Developer documentation for ${product.name}, a hotel management system.`,
  lang: 'en',
  base: product.base,
  lastUpdated: true,
  srcExclude: ['README.md'],
  ignoreDeadLinks: 'localhostLinks',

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
      { text: 'Architecture', link: '/architecture/overview', activeMatch: '/architecture/' },
      { text: 'Concepts', link: '/concepts/hotels', activeMatch: '/concepts/' },
      { text: 'Development', link: '/development/make-a-change', activeMatch: '/development/' },
    ],
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Introduction', link: '/guide/introduction' },
          { text: 'Run with Docker', link: '/guide/docker' },
          { text: 'Getting started', link: '/guide/getting-started' },
          { text: 'Build status', link: '/guide/status' },
        ],
      },
      {
        text: 'Architecture',
        items: [
          { text: 'Overview', link: '/architecture/overview' },
          { text: 'Database', link: '/architecture/database' },
          { text: 'Sign-in and security', link: '/architecture/security' },
        ],
      },
      {
        text: 'Concepts',
        items: [
          { text: 'Hotels and currency', link: '/concepts/hotels' },
          { text: 'Roles and permissions', link: '/concepts/access' },
          { text: 'Bookings and money', link: '/concepts/bookings' },
        ],
      },
      {
        text: 'Development',
        items: [
          { text: 'Make a change', link: '/development/make-a-change' },
          { text: 'Run the tests', link: '/development/tests' },
          { text: 'Secrets and data', link: '/contributing/secrets' },
        ],
      },
      {
        text: 'This site',
        items: [
          { text: 'Edit the documentation', link: '/contributing/documentation' },
          { text: 'Host it yourself', link: '/contributing/hosting' },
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
