# Gchess.dev

Chess in the browser with a coach that rates and explains every move, then reviews your game.
Play the computer at five levels, a friend on the same screen, or a friend online with a 6-character invite code. Accounts need only a username and a password, no email.

## Put it online (free)

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) and open **Workers & Pages**.
2. Create an application and import this GitHub repository.
3. Keep the settings as they are and press **Deploy**. The accounts database is created for you.

The site gets an address like `couch-chess.<your-name>.workers.dev`. Every later push to `main` updates it.

## Run it on your computer

```
npm install
npm run dev
```

## What is where

- `public/index.html`: the whole game, the sign-in screens, the privacy policy and the terms
- `src/worker.js`: accounts, sign-in, saved games and online games
- `src/engine.js`: chess rules, used by the server to check online moves
- `wrangler.jsonc`: hosting settings

Passwords are stretched in the browser (PBKDF2, 600,000 rounds) before they are sent, then salted and hashed again on the server.
There is no password reset, because no email is kept.

Fonts: Grandstander and Nunito Sans, SIL Open Font License.
