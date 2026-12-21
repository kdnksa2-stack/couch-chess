# Playora

Free games in the browser, installable as an app, and playable offline.

- **Board games:** Chess (with a move-rating coach), Checkers, Connect Four, Reversi, Ludo
- **Learn English:** Letter Hive, Daily lessons (for Arabic speakers), Word guess, Spelling bee (Classic and Party)
- **Quick games:** Tic-tac-toe, Memory cards, Snake, Rock paper scissors

Most games can be played against the computer, with a friend on the same device, or with a friend online using a 6-character invite code.
Accounts are optional and need only a username and password. Ratings come with ranks: Regular, Platinum, Champion, Grandmaster and Mythical.

## Put it online (free)

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) and open **Workers & Pages**.
2. Create an application and import this GitHub repository.
3. Keep the settings and press **Deploy**. The database is created for you.

Every push to `main` updates the site.

## Run it on your computer

```
npm install
npm run dev
```

## What is where

- `public/index.html`: home page with featured slides and all games
- `public/chess.html`: chess
- `public/games/`: every other game
- `public/common.js`, `public/common.css`: shared header, sign in, modes, How to play, invite codes, ratings
- `public/rules.html`, `public/legal.html`: rulebook, privacy policy and terms
- `public/sw.js`, `public/manifest.webmanifest`: app install and offline support
- `src/worker.js`: accounts, ratings, saved progress and online games
- `src/engine.js`: chess rules, used by the server to check online chess moves

Passwords are stretched in the browser (PBKDF2, 600,000 rounds) and salted and hashed again on the server. There is no password reset, because no email is kept.

Fonts: Grandstander and Nunito Sans (SIL Open Font License). Word list for Word guess: an-array-of-english-words (MIT).
