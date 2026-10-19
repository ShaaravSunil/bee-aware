# BeeAware · Field Guide

A React, Vite, and TypeScript field guide for honey bee and pesticide awareness. The frontend is static; a small Cloudflare Worker handles the optional OpenAI calls and weather lookup. There is no database or account system.

## Run locally

```bash
npm install
npm run dev
npm run build
```

Vite serves the static interface only. The `/api/analyze` and `/api/chat` endpoints run after deploying with the included Cloudflare Worker configuration.

## App behavior

- Check is the starting page. Main destinations are Check, Chat, Safety, Location, Prompts, and Profile, shown in a desktop sidebar and a single-row mobile menu.
- Emergency remembers the latest identified pesticide on this device, including its name, ingredients, concentration, and EPA registration number when available. It shows matching curated ingredient precautions and a product-label lookup alongside official emergency contacts. If no ingredient guide matches, it directs users to the exact label and Poison Control for product-specific guidance. It never uses an AI-generated treatment recommendation.
- The Check page offers **Take a photo** (mobile camera) and **Upload a photo** (photo library/files). Camera capture requests the rear camera where supported; browsers without capture support use their normal file picker. Both actions immediately run the same label analysis, and remain available beside the compact preview for another check. Cancelling a picker keeps the existing result. Desktop drag-and-drop is also supported.
- The image is not saved by the app. It is sent to OpenAI through the Worker; the Worker uses `store: false` for Responses API calls.
- Location and Prompts have their own tabs in the main navigation. Browser geolocation is requested only when the user taps its button. Coordinates are saved in local storage, used for Open-Meteo weather, and are not sent to OpenAI. If no saved location exists, Cloudflare's approximate network location is used when available.
- The Prompts page shows one editor at a time for Chat, Label, Bee safety, and Weather. Switching editors preserves drafts; Save changes persists all four prompts for later requests. Fixed safety instructions on the server cannot be overridden by editable prompts.
- Chat sends the current conversation to OpenAI and renders CommonMark and GitHub-flavored Markdown, including tables, task lists, links, and code blocks. Raw HTML is not executed. Chat messages remain in page memory and are not stored by the app.
- After a successful scan, **Ask about this pesticide** opens Chat with the latest product selected. Questions such as “How does it affect bees?” include the remembered product name, ingredients, concentration, registration number, and check time, plus matching curated/EPA references. The label photo and location are not resent, and a past check is not treated as current weather. Chat restores the latest product from the existing on-device identity record after refresh; scanning a new product replaces it. **General chat** starts a fresh conversation without that context; **New chat** reselects the latest product. Clearing pesticide history also removes the remembered product. Explicitly discussing another product takes priority over the scan.
- Settings and previously saved checks remain in browser local storage. Profile provides local-data controls; the reference-source preference does not change the AI photo-check workflow.

## Optional random forest

**Profile → Use random forest model** is off by default and saved on this device. Photo identification runs first. When enabled, exact matches for ten supported active ingredients use calculated molecular features to run the supplied forest in the Worker. The real predictions are then included in both the bee-safety and weather AI requests. Unsupported ingredients continue without invented inputs. No model or photo data is added to browser storage.

The original ONNX file is in `models/bee-toxicity/model.onnx`. Its 90 trees are compiled into a small TypeScript evaluator; Cloudflare does not need Python, WASM, or a native ONNX runtime. The 212 input columns follow the supplied CSV exactly, without its `label` target or additional scaling. Class **1 means toxic**. The meaning of `ppdb_level` is unknown, so all three observed codes (0, 1, 2) are evaluated separately for Contact, Oral, and Other exposure: nine sensitivity scenarios per ingredient. Disagreement is shown explicitly. A class-0 result is not a guarantee of safety, and the forest does not classify whole mixtures, human safety, or application weather.

Coverage: imidacloprid, clothianidin, thiamethoxam, permethrin, bifenthrin, carbaryl, sulfoxaflor, chlorothalonil, captan, and glyphosate. Structures and PubChem IDs are recorded in `models/bee-toxicity/compounds.json`; 204 molecular descriptors are calculated with pinned RDKit. Brand names, salts, Bt, and variable soap mixtures are not silently converted to a supported molecule. The original training RDKit version and meaning of PPDB codes still need verification before scientific validation; runtime parity alone does not establish predictive accuracy.

To regenerate the model assets in a Python virtual environment:

```bash
pip install -r scripts/requirements-model.txt
python scripts/build_bee_model.py --features-csv /path/to/test_noSMILES_featurized.csv
npm test
```

The compiler checks predictions against native ONNX Runtime on all 207 supplied rows plus 40 threshold-edge vectors. Committed fixtures let `npm test` independently verify the TypeScript evaluator without Python (Node.js 24 is recommended for these native TypeScript tests). The uploaded CSV's row labels are never used as feature inputs or ingredient identities.

## EPA-backed Chat

Chat retrieves matching product records from a bundled [EPA PPIS snapshot](https://www.epa.gov/ingredients-used-pesticide-products/ppis-download-product-information-data) before calling OpenAI. The snapshot contains **19,782 active Section 3 products**, dated **2026-10-12**, with registration numbers, product/alternate names, registrant, signal word, restricted-use flag, and available formulation ingredients. Registration-number matches are exact; name/ingredient searches return up to four examples and tell the AI when more matches exist. A three-part distributor registration is not silently treated as its parent.

Each matched answer includes EPA source links. This is not a live EPA API, full label text, bee-toxicity dataset, or a legal-use determination. It excludes cancelled products, Section 24(c), and distributor registrations; a missing match says nothing about registration status. Missing formulation data is unknown, not ingredient-free. Signal words are never interpreted as bee-risk ratings. PPIS is unrelated to the model's unknown PPDB code. If the snapshot cannot be loaded, Chat remains usable and reports that EPA records were not checked.

`scripts/refresh_epa_ppis.py` downloads EPA's XML and joins its active products to `formula.txt` and `chemname.txt` using EPA's published 2021 data dictionary. The current XML has empty formulation lists. File hashes and source dates are retained in `public/data/epa-ppis.json`; impossible source percentages are represented as null. Refresh manually, review the generated changes, test, and redeploy:

```bash
python3 scripts/refresh_epa_ppis.py
npm test
npm run build
```

No EPA data is fetched from a third party during a chat request. The Worker loads the static JSON through its assets binding and caches its search index. Pages Functions use a same-origin asset fetch. The first lookup builds the index; include this cold-start CPU cost when choosing Cloudflare limits for a public deployment.

The interface uses DM Sans, warm white surfaces, honey accents, and deep green controls. Result cards separate bee risk, people safety, and weather; label details and sources expand on demand. The uploaded-photo preview is compact, with separate camera and upload controls. Keyboard focus, reduced motion, and large tap targets are supported.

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
