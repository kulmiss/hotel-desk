# Host it yourself

The documentation builds into plain files, so any web host can serve it. It does not need the app, a database or Node.js on the host.

## Build it

You need [Node.js](https://nodejs.org/) 22 or newer.

```sh
cd docs
npm ci
npm run build
```

The finished site is the folder `docs/.vitepress/dist`. To check it first, run `npm run preview`.

## Put it online

Upload everything **inside** `docs/.vitepress/dist` to your host. If the host builds from GitHub for you, use these settings:

| Setting | Value |
| --- | --- |
| Root folder | `docs` |
| Build command | `npm run build` |
| Output folder | `.vitepress/dist` |
| Node.js version | 22 |

## If it is not at the top of a domain

For an address such as `example.com/docs/`, set `base` to `'/docs/'` in `docs/.vitepress/product.mjs` before you build. Without this, the pages open without their styling.

## Keep it private

The site has no login of its own. If only some people should read it, turn on password or access protection at the host **before** you share the address. The same pages can also be read in the repository for as long as it is public.
