# GRALE demo backend

A small Cloudflare Worker that holds the Claude API key and asks the models for
definitions (Haiku) and rewrites (Sonnet). It also serves the site, so one
command runs everything on your own computer. No Cloudflare account is needed.

Needs Node 22.19 or newer.

1. Save the key outside this repository, in `~/.grale.env`. Paste it when asked;
   it won't show on screen.

   ```sh
   printf "Paste the key, then press Return: "; read -rs KEY; echo
   (umask 077; printf 'ANTHROPIC_API_KEY=%s\n' "$KEY" > ~/.grale.env); unset KEY
   ```

2. From this folder:

   ```sh
   npm install
   npm start
   ```

3. Open http://localhost:8000/grale/demo/

The terminal prints the tokens and approximate cost of every request.

`npm start` stops with "not found" if the key file is missing. To use the demo
without a key, run `python3 -m http.server 8000` from the top of the repository
instead, and it shows the saved samples.
