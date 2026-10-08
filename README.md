# Bee Chemistry · Field Guide

A React, Vite, and TypeScript field guide for honey bee and pesticide awareness. The frontend is static; a small Cloudflare Worker handles the optional OpenAI calls and weather lookup. There is no database or account system.

## Run locally

```bash
npm install
npm run dev
npm run build
```

Vite serves the static interface only. The `/api/analyze` and `/api/chat` endpoints run after deploying with the included Cloudflare Worker configuration.

## App behavior

- Check is the starting page. Main tabs are Check, Safety, Profile, Chat, Location, and Prompts.
- Emergency remembers the latest identified pesticide on this device, including its name, ingredients, concentration, and EPA registration number when available. It shows matching curated ingredient precautions and a product-label lookup alongside official emergency contacts. If no ingredient guide matches, it directs users to the exact label and Poison Control for product-specific guidance. It never uses an AI-generated treatment recommendation.
- The Check page starts with a pesticide-label image upload. Choosing an image immediately sends it to the same-origin Worker for label identification, bee/human-safety context, and a weather assessment when weather data is available.
- The image is not saved by the app. It is sent to OpenAI through the Worker; the Worker uses `store: false` for Responses API calls.
- Location and Prompts have their own tabs in the main navigation. Browser geolocation is requested only when the user taps its button. Coordinates are saved in local storage, used for Open-Meteo weather, and are not sent to OpenAI. If no saved location exists, Cloudflare's approximate network location is used when available.
- The Prompts page lets users edit and persist local prompt templates, with the Chat prompt listed first. Those templates are included in later label analysis and chat calls. Fixed safety instructions on the server cannot be overridden by editable prompts.
- Chat sends the current conversation to OpenAI and renders CommonMark and GitHub-flavored Markdown, including tables, task lists, links, and code blocks. Raw HTML is not executed. Chat messages remain in page memory and are not stored by the app.
- My Pesticides history and settings are stored in browser local storage.

Always verify the exact product, crop, and use on its current label. AI output and this guide are educational only—not product clearance, medical advice, or agronomic advice.

## Deploy to a Cloudflare Worker with static assets

This repository includes `wrangler.jsonc` and `src/worker.ts`. They serve `dist/` as static assets and route `/api/analyze` and `/api/chat` through the Worker, avoiding the “variables cannot be added to a Worker that only has static assets” configuration problem.

1. Build the site with `npm run build`.
2. In Cloudflare **Workers & Pages**, create or open a Worker that uses this repository/configuration. The Wrangler configuration uses `dist` as its static asset directory and runs the Worker first for `/api/*`.
3. In the Worker’s **Settings → Variables and Secrets**, add `OPENAI_API_KEY` as an encrypted **Secret** (not a plain variable). Do not use a `VITE_` prefix or put the key in React code, GitHub, or a committed `.env` file.
4. Deploy with `npx wrangler deploy` from the repository root (or configure your Git integration to use the same Wrangler configuration). Deploy again after setting the secret.

The API key is available only to Worker code and is never bundled into `dist/`. The Chat page offers GPT-6 Luna, GPT-6.1 Sol, and GPT-6 Astra; model availability depends on the OpenAI project associated with the key.

### Git-integrated Cloudflare Pages alternative

The `functions/` directory also contains Pages Function handlers for `/api/analyze` and `/api/chat`. A Pages project can use build command `npm run build`, output directory `dist`, and an encrypted `OPENAI_API_KEY` in the Pages project’s **Settings → Variables and Secrets**. Keep `functions/` at the repository root. Do not configure a Pages project as a static-only Worker if you need API secrets or these routes.

The demo endpoint is callable by anyone who can access the site. Use Cloudflare Access or rate limiting for private previews, and set a spending limit/alert for the OpenAI project. The same-origin check is not user authentication.
