# Drawing the next project

Will’s homepage is a small illustrated book. A mouse in a rust jacket lives in a card catalog. A bluebird brings news. A little red wagon carries whatever needs moving. Pick a character when they have a job to do.

## Start with the work

Write down one question a reader might ask. Find an action or a missing object that makes the question visible. The gap in a purchase history becomes an empty crate between two full ones. A query that selects a word becomes a bird delivering one flashcard. For a future piece on duplicates, the mouse might find two identical letters in the mailbox.

Open with the question or observation. Explain the method in a sentence or two. Keep exact terms, limitations and numbers in the text, where a reader can select them. Give each resource a specific link name.

## Add a page or an entry

- Copy an article inside .archive in index.html for a short entry. Give it a unique, stable id and preserve old fragments. Give the entry a descriptive link to the local story.
- For a feature, follow the GRALE article. Use one wide scene with a single clear action. Keep the text first in the HTML. Use a short descriptive alt for a narrative scene and empty alt for a decorative spot.
- For a long post, reuse the moon, section rules, CSS color variables and heading font from portfolio.css. Keep prose near 65 characters per line. Save illustrations for the opening or a change of subject. Charts and code should remain readable independently of the pictures.

## Connect a new story

Use grale/index.html as a starting point. Create a directory with an index.html and link it from the homepage. Reuse portfolio.css and story.css. Keep the desktop layout readable when reduced to a single column. Put project-specific interaction in a local script. Include enough explanation for a reader to follow the main result without running any code.

Keep the original paper, code, recording or dataset in the sources section. Credit collaborators, explain which figures were adapted and distinguish sample inputs from measured results. Use a stable homepage fragment as the back link. Update the preceding story’s next link and point the new story at its successor.

## Prepare the art

Use the existing WebP files in images/woodland as references. The woodland vignettes were generated with OpenAI image generation. The research plots are from the original project papers. Keep fine brown pen contours, directional hatching, modest watercolor washes, ochre grass, moss green, faded blue and rust. Leave white around each vignette so multiply blending lets the page show through. Check the silhouette at phone size.

Export wide scenes at about 1024 × 512 and small spots at about 340 pixels wide. Include intrinsic dimensions. Use lazy loading below the first screen. The heading font is a Latin subset of Fraunces from Google Fonts (opsz 65, SOFT 78, WONK 1, weight 560). The license is in fonts/OFL.txt.
