# Couch Chess

Chess in the browser with four talking coaches: Midnight the staring cat, Tank the big friendly dog, Madame Plum the fancy cat and Gruffold the old dog.
Play the computer at five levels or a friend on the same screen. Accounts need only a username and a password, no email.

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
- `src/worker.js`: accounts, sign-in and saved games
- `wrangler.jsonc`: hosting settings

Passwords are stretched in the browser (PBKDF2, 600,000 rounds) before they are sent, then salted and hashed again on the server.
There is no password reset, because no email is kept.

Fonts: Grandstander and Nunito Sans, SIL Open Font License.
