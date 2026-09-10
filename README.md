# Civic Brief

A static React, Vite, and TypeScript site. It has no backend, database, or Cloudflare Worker.

## Run locally

```bash
npm install
npm run dev
```

Create a production build with:

```bash
npm run build
```

## Deploy to Cloudflare Pages

1. Push this folder to a GitHub repository.
2. In Cloudflare, open **Workers & Pages** → **Create application** → **Pages** → **Import an existing Git repository**.
3. Choose the repository and use these build settings:
   - Build command: `npm run build`
   - Build output directory: `dist`
4. Deploy. Cloudflare Pages will redeploy the static site from future GitHub pushes.
