# Edit this site

This site is built with [VitePress](https://vitepress.dev/) from the Markdown files in the `docs` folder. It has its own dependencies, so it never affects the app.

## Change a page

Use **Edit this page on GitHub** at the bottom of any page, or edit the file and preview it:

```sh
cd docs
npm ci
npm run dev
```

## Add a page

1. Create a Markdown file in the right folder, such as `docs/guide/my-page.md`.
2. Add it to `sidebar` in `docs/.vitepress/config.mjs`.
3. Run `npm run build`. It fails if a link between pages is broken.

## The product name

The name may change, so it is stored once, in `docs/.vitepress/product.mjs`. In Markdown, write <code>%PRO<span>DUCT%</span></code> where the name should appear.

## Rules for content

- Describe what is in the main branch. Mark anything else as coming.
- Test every command before you add it.
- Follow [Secrets and data](./secrets): this site is public.

## Publishing

Every pull request that changes `docs` is test-built. When it is merged into the main branch, GitHub Actions publishes the site to GitHub Pages. The workflow is `.github/workflows/docs.yml`.
