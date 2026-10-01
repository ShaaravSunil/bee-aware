# Bee Chemistry · Field Guide

A static React, Vite, and TypeScript field guide for checking pesticide active ingredients against a curated honey bee risk catalog. There is no backend, database, account system, or Cloudflare Worker.

## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

## App behavior

- Learn, Check, My Pesticides, Safety, and Profile screens are available from the bottom navigation.
- The catalog is bundled in `src/data.ts`; results are educational ingredient-level screens and link to source material and EPA product labels.
- Confirmed checks are saved in browser local storage. Label photos are previewed locally and are not retained.
- Voice search uses the browser's speech feature. Processing depends on browser settings and may use the browser vendor's speech service; typing is always available.
- Location is manual and weather is selected manually. The app does not request GPS or fetch weather.

Always verify the exact product, crop, and use on its current label. The guide is not medical or agronomic advice.

## Deploy to Cloudflare Pages

1. Push this folder to a GitHub repository.
2. In Cloudflare, open **Workers & Pages** → **Create application** → **Pages** → **Import an existing Git repository**.
3. Set the build command to `npm run build` and the build output directory to `dist`.
4. Deploy. Cloudflare Pages will redeploy the static site from future GitHub pushes.
