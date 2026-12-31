# Design guide

This is a static site in plain HTML, CSS and JavaScript, with no build step. GitHub Pages serves it.

To add an article, copy `_template/` to a new top-level folder and replace the sample text. Artwork follows `_woodland.md`.

## Where styles live

- `portfolio.css`: colors, fonts, navigation and the homepage.
- `story.css`: the 660px text column, figures, captions, tables and controls.
- `paper.css`: articles, including equations, footnotes and chart titles.

Put a rule in one of these files, not in a page. If a fix is needed on one article, check whether the others need it too.

## Equations

- Write them in MathML inside `.formula-display`, which centers them. Give each an `aria-label` that reads it aloud.
- Define symbols just before the equation in a bulleted `<ul class="symbols">`, with every symbol in `<math>`.
- Check the equation against its source.

## Footnotes

- Use the `.footnote` markup from the template. Leave no space between the number and the text before it.

## Charts

- Show only real data. Prefer the original image. Never make up values to redraw a chart. If a redrawn chart's points were read off an image, its caption must say they are approximate.
- Every chart has exactly one title, inside its white box and in DejaVu Sans, the font of matplotlib's own titles.
  - An image that came with a title needs nothing more.
  - An image without one goes in `.titled-plot` with a `.plot-title`. Add `title-inside` if the image has blank space at the top; the title then sits in that space. Otherwise it gets a white strip above the image.
  - An inline SVG chart draws its title as `<text class="plot-title">` on a white background.
- Diagrams and screenshots don't need a title.

## Captions

- Use `<figcaption>`, starting with "Figure 1:". The shared styles line it up with the body text, so don't set its margins or width in a page.
- Every image needs alt text that says what it shows.

## Every page

- An article based on a paper links to the PDF once, just before the references, with "See the original paper".
- Include the Cloudflare analytics script before `</body>`. Copy it from the template.
- Check the page at about 1100px and 390px wide. Nothing should scroll sideways except tables and code.

## Homepage cards

- A card has a short category label ("NLP", "Webinar"), a title, one sentence, and one or two links in `.card-links`.
- Put the more compelling link first. The title (`.card-title`) goes to the same place, on every card.
- Links are lowercase and start with a verb: "read the paper", "see the demo", "watch the webinar".
- "read the paper" opens the article page. Link the PDF only from the article, not from the card.
- A page can stay live without a card. Don't add or remove cards unless asked.

## Files that stay off the site

`CLAUDE.md` and `_template/` are for editing only. `_config.yml` keeps them out of GitHub Pages, and `.assetsignore` keeps them out of the GRALE demo's upload.
