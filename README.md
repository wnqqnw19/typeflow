# TypeFlow
A local-first English typing practice web application.

## Setup
Install Node.js 22 LTS, then run:

```bash
npm install
npm run dev
```
Open http://localhost:3000.

## Production
```bash
npm run typecheck
npm run build
npm start
```
Deploy as a Next.js project on Vercel if desired. `OPENAI_API_KEY` and
`OPENAI_MODEL` are optional; without them, the coach uses built-in lessons.

## Windows desktop application

Build the installer with:

```bash
npm run desktop:dist
```

The x64 installer and directly runnable portable application are written to
`release/TypeFlow-Setup-1.0.1.exe` and `release/TypeFlow-Portable-1.0.1.exe`.
To run the desktop application directly during development, use
`npm run desktop:dev`.
The installer is unsigned unless a Windows code-signing certificate is added,
so Windows SmartScreen may ask for confirmation on first launch.

## Features
Timed and untimed tests, six built-in lesson categories, custom text, live WPM and accuracy, keyboard hints, light/dark themes, local history, a recent speed chart, and optional AI-generated coaching lessons. History is stored in localStorage via Zustand (up to 500 tests). Timed built-in lessons repeat their passage to provide more text. WPM uses correctly positioned characters divided by five per minute; accuracy counts inserted characters including mistakes later corrected. Editing earlier text may count the changed suffix as new attempts. No authentication, server database, or multiplayer services are included.

## Structure
- app/page.tsx: practice engine and dashboard
- app/globals.css: responsive styles
- lib/lessons.ts: built-in lesson bank
- lib/store.ts: persistent state

Dependencies must be installed before building. This package has not been browser-tested in the delivery environment.

