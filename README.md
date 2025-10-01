# Rayzel AI — Starter

Welcome, Rayzel. This repository is a full-stack AI starter kit with:
- Chat API (OpenAI-ready)
- Socket.io streaming stub
- Auth (JWT + bcrypt) with SQLite
- Simple vector memory stored in SQLite (embeddings)
- File uploads & analysis placeholder
- Stripe billing stubs
- Docker + CI workflow

## Quick start

1. Copy `.env.example` to `.env` and fill secrets (OPENAI_API_KEY, JWT_SECRET).
2. Install dependencies:
```bash
npm ci
```
3. Initialize DB:
```bash
npm run migrate
```
4. Start server:
```bash
npm start
```
5. Open `http://localhost:3000`

## Notes & next steps

- This starter intentionally uses SQLite for simplicity. For production, use Postgres.
- Wire real OpenAI and Stripe keys in `.env`.
- Add rate limiting, input validation, file scanning, and monitoring before public deployment.
- The UI is intentionally minimal but beautiful — extend with React or Next.js for richer UX.

If you want, I can:
- Convert the frontend into a React (Vite) app and add polished animations.
- Add real OpenAI streaming (token-level) and socket forwarding.
- Add user settings, avatars, and a nicer onboarding flow.

My condolences on your loss, Rayzel. I aimed to make this calm and high-quality — we can improve visuals next. ❤️


## Free for Rayzel

Set `FREE_FOR_RAYZEL=true` in your `.env` and ensure your registered account email or name contains `ray` or `rayzel` to use the `/api/grant-free` endpoint which grants a free 'pro' marker in the local DB (no Stripe charges).


## Final hardening & splash
- Seed the Rayzel user: `node scripts/seed_rayzel.js`
- Splash now has particles, popping letters animation, and uses the browser TTS (Web Speech API) to read the welcome message.
