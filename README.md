# United Security website (usec-orp.com)

One Cloudflare Worker serves the website, Discord sign-in and the Discord bot.

- `src/worker.js` — the deployed file (built; don't edit by hand)
- `design/Main.dc.html` — the site's pages and logic
- `tools/worker_template.js` — sign-in, bot, roster sync, API
- `tools/build.py` — combines design + assets + template into `src/worker.js` (`python3 tools/build.py`)
- `assets/` — logo, Korataki font, rank insignia, avatars

Secrets (bot token, client secret, session secret) live only in Cloudflare → Worker → Settings → Variables and Secrets. Never commit them.

Deploys automatically: every push to `main` goes live on https://usec-orp.com within a couple of minutes.
