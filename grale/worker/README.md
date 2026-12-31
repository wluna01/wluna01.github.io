# GRALE demo backend

A small Cloudflare Worker that holds the Claude API key and asks the models for
definitions (Haiku) and rewrites (Sonnet). With a Google Cloud key, it also reads
aloud with Google's Neural2 voices. It serves the site, so one
command runs everything on your own computer. No Cloudflare account is needed.

Needs Node 22.19 or newer.

1. Save the key outside this repository, in `~/.grale.env`. Paste it when asked;
   it won't show on screen.

   ```sh
   printf "Paste the key, then press Return: "; read -rs KEY; echo
   (umask 077; printf 'ANTHROPIC_API_KEY=%s\n' "$KEY" > ~/.grale.env); unset KEY
   ```

2. Optional, for Google's voices: add a Google Cloud API key that is restricted to
   the Cloud Text-to-Speech API. Without it, the browser's own voice is used.

   ```sh
   printf "Paste the Google key, then press Return: "; read -rs KEY; echo
   printf 'GOOGLE_TTS_API_KEY=%s\n' "$KEY" >> ~/.grale.env; unset KEY
   ```

3. From this folder:

   ```sh
   npm install
   npm start
   ```

4. Open http://localhost:8000/grale/demo/

The terminal prints the size and approximate cost of every request. Audio is
kept in `.wrangler/`, so replaying a passage isn't paid for twice.

## Limits

Set in `wrangler.jsonc`: $1 a day for everyone together, $0.50 a day for one
internet address, and 120 requests a minute for one internet address. Days
follow UTC. When a limit is reached, readers get the saved passages and
definitions and their browser's voice.

http://localhost:8000/api/usage shows what each day cost and which days reached
the limit. Online, it asks for a key.

## Put it online

Needs a free Cloudflare account. From this folder:

```sh
printf 'USAGE_KEY=%s\n' "$(openssl rand -hex 16)" >> ~/.grale.env   # once
npx wrangler login                                                   # once
npm run deploy
```

This uploads the Worker, a copy of the site, and the keys in `~/.grale.env`,
which Cloudflare stores as secrets. It prints the Worker's address. Put that in
`grale/demo/config.js`, so the page on GitHub Pages knows where to ask.

Run `npm run deploy` again after changing this folder or a story. The usage
page is then at `/api/usage?key=`, followed by your `USAGE_KEY`.

## Without a key

`npm start` stops with "not found" if the key file is missing. To use the demo
without a key, run `python3 -m http.server 8000` from the top of the repository
instead, and it shows the saved samples.
