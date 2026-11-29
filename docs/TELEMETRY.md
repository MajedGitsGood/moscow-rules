# Telemetry: turning it on

Same setup as Hall of Mirrors. `js/telemetry.js` ships **switched off**: with its two config values
blank, nothing external loads and no data leaves the player's browser. Both values are public by
design, so they are safe to commit. Local play (`npm start`, localhost) is never counted.

## What gets counted

Only named events, never game content (no orders, reports or anything Claude wrote):

| Event | When |
|---|---|
| `game-started-{claude,bot,hotseat}` | a new game is set up |
| `game-{won,lost,drawn,surrendered}-{claude,bot}`, `game-finished-hotseat` | the debrief opens (once per game) |
| `game-left-{mode}` | the player leaves and deletes a game |
| `claude-offline` | Claude stops playing Karla mid-game (the bot takes over) |
| `js-error`, `js-rejection` | an uncaught error |

Plus GoatCounter's usual page view. Do Not Track turns analytics off.

## 1. Analytics: GoatCounter (free, cookie-free)

In the GoatCounter account you use for Hall of Mirrors, add a new site (e.g. code `spymaster`, so
the dashboard is `https://spymaster.goatcounter.com`). Set `goatcounterCode: 'spymaster'` in
`js/telemetry.js`. No cookie banner is needed.

## 2. Errors: Sentry (free tier)

Make a new **Browser JavaScript** project in Sentry (separate from Hall of Mirrors, so the errors
don't mix). Copy the hex key from its Loader Script URL
(`https://js.sentry-cdn.com/<KEY>.min.js`) into `sentryLoaderKey`.

## 3. Ship it

Release as usual (`/release`). On the live site, play a game and check the dashboard within a
minute. Set `window.DEBUG = true` in the console to see `track()` calls locally.
