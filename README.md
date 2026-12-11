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

To create the no-install Windows x64 executable, run:

```bash
npm run desktop:portable
```

Double-click `release/TypeFlow-Portable-1.0.3.exe` to open TypeFlow. Allow time
for the portable launcher to extract its bundled runtime. The executable is
unsigned, so Windows SmartScreen may display a warning.

Use `npm run desktop:dev` to run the desktop app during development or
`npm run desktop:dist` to build both the installer and the portable executable.

## Features
Timed and untimed tests, six built-in lesson categories, custom text, live WPM and accuracy, keyboard hints, light/dark themes, local history, a recent speed chart, and optional AI-generated coaching lessons. History is stored in localStorage via Zustand (up to 500 tests). Timed built-in lessons repeat their passage to provide more text. WPM uses correctly positioned characters divided by five per minute; accuracy counts inserted characters including mistakes later corrected. Editing earlier text may count the changed suffix as new attempts. No authentication, server database, or multiplayer services are included.

## Structure
- app/page.tsx: practice engine and dashboard
- app/globals.css: responsive styles
- lib/lessons.ts: built-in lesson bank
- lib/store.ts: persistent state

Dependencies must be installed before building. This package has not been browser-tested in the delivery environment.

