# 🧙 Magic Inventory Web

Web client for **Magic Inventory**, built with **React 19 + Vite + TypeScript**: track
your *Magic: The Gathering* collection, recognize cards with your camera, build and
playtest decks, and play real-time matches against other users.

> 🤖 **Built with AI-assisted development (Claude Code).** I defined the initial architecture and patterns (DDD, ports and adapters), and I decide every feature and test the result; the code itself is AI-generated.

🔗 **Live site:** [magic-inventory-web.vercel.app](https://magic-inventory-web.vercel.app)
🔗 **API:** [magic-inventory-api](https://github.com/arxeus99/magic-inventory-api)

---

## 📑 Contents

- [✨ Features](#-features)
- [🧰 Tech stack](#-tech-stack)
- [🚀 Running locally](#-running-locally)
- [🗂️ Project structure](#️-project-structure)
- [📦 About `lib/api/`](#-about-libapi)
- [☁️ Deployment](#️-deployment)

---

## ✨ Features

- 🔐 **Sign in with Google**; each user has their own collection, wishlist and decks.
- 📦 **Inventory**: search, filters by color/rarity/set, sorting, grouping by card type,
  grid or list view, foil marker and total collection value in euros.
- 📷 **Camera recognition**: take a photo of a physical card and identify it either by
  **image matching** on the server or by **in-browser OCR** (`tesseract.js`) of the name.
- 🔍 **Printing picker** to choose the exact edition of each card.
- 📈 **Price history chart** on each card's page (`recharts`).
- 🃏 **Deck builder** for Standard and Commander with live legality checks, the tokens the
  deck can create, and an ownership prompt when a card isn't in your collection.
- 🏛️ **Commander precons**: import an official precon in one go and compare your deck
  against the original list.
- 🎲 **Solo playtest**: draw, mulligan, drag cards onto the battlefield, tap, counters,
  tokens, life and commander tax — all running in the browser.
- ⚔️ **Real-time multiplayer**: create or join a match by code and play live through
  Socket.IO; the server keeps each player's hand and library hidden from the rest.
- 🛡️ **Admin panel** for users with the admin role.
- 📱 **Responsive**: hamburger menu, tables that turn into cards and swipe gestures on
  mobile.

---

## 🧰 Tech stack

- **React 19**, **React Router 7**, **TanStack Query** for server state
- **Socket.IO client** for live matches
- **tesseract.js** (WebAssembly OCR) and **recharts**
- Pages are **lazy-loaded**, so heavy dependencies (OCR, charts) only load where needed
- Linting with **oxlint**

---

## 🚀 Running locally

Requires the [API](https://github.com/arxeus99/magic-inventory-api) running (by default
on `http://localhost:3000`) and a Google OAuth client ID.

```bash
cp .env.example .env   # VITE_API_BASE_URL and VITE_GOOGLE_CLIENT_ID
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## 🗂️ Project structure

```
src/
  lib/
    api/             # Typed DTOs + MagicInventoryApiClient (fetch-based, no React)
    AuthContext.tsx  # Google login, session restore with retry/backoff
    authStorage.ts   # Session token persistence (localStorage)
    matchSocket.ts   # Socket.IO connection for live matches
    playtest.ts      # Solo playtest state and reducer
    ...              # formatting, mana symbols, hooks (autocomplete, swipe, view mode)
  components/        # CameraCapture, PrintingPicker, CardThumb, PreconDeckImportPanel, ...
  pages/             # Inventory, AddCard, CardDetail, Decks, DeckDetail, Playtest,
                     # MultiplayerLobby, Match, Wishlist, Admin, Login
```

---

## 📦 About `lib/api/`

`lib/api/` is deliberately independent of React: just types and a `fetch`-based client.
It can be reused unchanged in a future React Native app, where only the token storage
would change.

---

## ☁️ Deployment

Deployed on **Vercel** (free tier) with manual deploys:

```bash
vercel --prod --yes
```

`vercel.json` rewrites every route to `index.html` so client-side routes don't 404 on
reload. The API runs on Render's free plan, which sleeps when idle; the client retries
the session check with backoff instead of logging the user out while it wakes up.
