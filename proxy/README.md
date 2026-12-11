# Tangent AI proxy

A small Cloudflare Worker that lets Tangent use AI without ever putting an API key in the browser.

1. Install Wrangler and log in: `npx wrangler login`
2. Edit `wrangler.toml` and set `ALLOWED_ORIGIN` to the address of your Tangent site, for example `https://your-name.github.io`.
3. Add your key as a secret: `npx wrangler secret put ANTHROPIC_API_KEY`
4. Deploy: `npx wrangler deploy`
5. Copy the Worker URL (for example `https://tangent-ai.your-name.workers.dev`), open Tangent → Settings → AI features, paste it, press **Test connection** and then **Save and turn on**.

The Worker accepts four tasks: `ping`, `tutor`, `generate` and `grade`. It rejects other origins, limits each IP to 30 requests per minute (best effort, per Worker instance) and caps request size at 200 kB.
