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

`npm start` stops with "not found" if the key file is missing. To use the demo
without a key, run `python3 -m http.server 8000` from the top of the repository
instead, and it shows the saved samples.
