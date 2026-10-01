# Bee Chemistry · Field Guide

A React, Vite, and TypeScript field guide for checking pesticide active ingredients against a curated honey bee risk catalog. The site is served as static files, with one Cloudflare Pages Function (`/api/chat`) acting as a small server-side proxy for the optional OpenAI chat. There is no database or account system.

## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

The regular Vite dev server does not run Cloudflare Pages Functions, so the chat endpoint is only available in a Cloudflare deployment or through the optional Wrangler Pages dev server.

## App behavior

- Learn, Check, My Pesticides, Safety, and Profile screens are available from the bottom navigation.
- The catalog is bundled in `src/data.ts`; results are educational ingredient-level screens and link to source material and EPA product labels.
- Confirmed checks are saved in browser local storage. Label photos are previewed locally and are not retained.
- Voice search uses the browser's speech feature. Processing depends on browser settings and may use the browser vendor's speech service; typing is always available.
- Ask AI sends the current conversation to the OpenAI Responses API through a same-origin Pages Function. Chat messages stay in page memory and are not stored by this app. The function uses `store: false` for API responses.
- Location is manual and weather is selected manually. The app does not request GPS or fetch weather.

Always verify the exact product, crop, and use on its current label. The guide is not medical or agronomic advice.

## Deploy to Cloudflare Pages and set the OpenAI secret

1. Push this folder to a GitHub repository.
2. In Cloudflare, open **Workers & Pages** → **Create application** → **Pages** → **Import an existing Git repository**.
3. Set the build command to `npm run build` and the build output directory to `dist`. Keep `functions/` at the repository root; Cloudflare Pages detects it automatically.
4. In the Pages project, open **Settings** → **Variables and Secrets** (sometimes shown under **Environment variables**) and add a **Secret** named `OPENAI_API_KEY`. Paste the API key as the value and save. Add it to the Production environment, and also Preview if you intend to test chat on preview deployments. Do not use a `VITE_` prefix and do not put the key in React code, GitHub, or a committed `.env` file.
5. Redeploy the project so the Function receives the secret. Cloudflare makes the value available server-side as `env.OPENAI_API_KEY`; the browser only calls `/api/chat` and never receives the key.
6. Deploy. Cloudflare Pages will redeploy from future GitHub pushes.

The Chat page offers GPT-6 Luna, GPT-6.1 Sol, and GPT-6 Astra. Model availability depends on the OpenAI API project associated with the key. The API request goes to the Responses API; the key is restricted to the Pages Function and is not bundled into `dist`.

### Local Pages Function testing

The plain `npm run dev` starts Vite only. To test the Cloudflare Function locally, install/use Wrangler and create an ignored `.dev.vars` file in the repository root containing:

```text
OPENAI_API_KEY=your_openai_api_key
```

Then run `npm run build` followed by `npx wrangler pages dev dist`. Never commit `.dev.vars`; it is included in `.gitignore`.

### Before sharing a public demo

The Pages Function limits message size and output length, but the demo endpoint is still callable by anyone who can access the site. Configure Cloudflare rate limiting or Cloudflare Access for private previews, and set a spending limit/alert for the OpenAI project. Do not rely on the same-origin check as user authentication.
