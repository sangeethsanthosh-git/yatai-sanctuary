# Yatai Sanctuary

A calm, interactive seasonal pixel-art yatai stall built with zero external dependencies, procedural Web Audio soundscapes, and privacy-first anonymous presence.

## Features
- **Five Seasons & Day/Night**: Switch between Spring, Summer, Rainy, Autumn, and Winter in Day or Night lighting with Bayer-dithered pixel skies, moon, fireflies, falling snow, rain splashes, and fluttering calligraphy banner.
- **Tactile Interactions**: Click the stall counter for warm tea, pet the calico cat, ring the bicycle bell, tap the glass wind chime (*furin*), toggle the paper lantern, or sit on the wooden bench.
- **Procedural Cozy Audio**: Web Audio API rain, breeze, warm lo-fi pad, and gentle SFX with a built-in Mixer (no audio files downloaded).
- **Calm Desk Companion**: Focus timer, Zen Mode (hide all UI), and ephemeral "Release a Thought" sky lanterns (nothing typed is ever stored).
- **Zero-Data Anonymous Presence**: Uses an in-memory WebSocket relay (`server.js`, zero cookies, zero IP logging, zero database) or local `BroadcastChannel` tab sync when hosted statically.

## Run Locally (with live multi-tab WebSocket presence)
```sh
node server.js
```
Open `http://localhost:8765/`.

## $0 Free Hosting
1. **Frontend (GitHub Pages)**: Automatically deployed from `main` via `.github/workflows/deploy-pages.yml`.
2. **Global Multi-User Presence (Optional $0 Render Free Tier)**:
   - Connect this repository as a **Web Service** on [Render](https://render.com) (free plan, no credit card needed; `render.yaml` is included).
   - Once deployed (e.g., `https://yatai-sanctuary.onrender.com`), open your GitHub Pages site with `?ws=wss://yatai-sanctuary.onrender.com/ws` (or set `window.YATAI_WS_URL` in `index.html`).
