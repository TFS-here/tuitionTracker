# Quick Log Proxy (Cloudflare Worker)

Free-tier serverless proxy that keeps `GEMINI_API_KEY` off the mobile client, verifies Firebase Auth ID tokens against Google's public JWKS, enforces per-user rate limits, and returns strict schema-validated JSON.

## Deploy (4 commands)

```bash
cd workers/quick-log
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

Copy the deployed `https://<name>.<subdomain>.workers.dev` URL into your root `.env`:

```env
EXPO_PUBLIC_QUICK_LOG_API_URL=https://<name>.<subdomain>.workers.dev
```

Restart Metro (`npx expo start --clear`) so Expo picks up the new env var.

## Evaluation Suite

Test prompt parsing accuracy across 15 English, Banglish, Bengali, ambiguity, and prompt-injection cases:

```bash
GEMINI_API_KEY=YOUR_KEY node workers/quick-log/eval.mjs
```
