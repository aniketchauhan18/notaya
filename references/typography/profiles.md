# Document profiles

Choose the presentation before writing. Set profile in guide.yaml or study.json.

| Profile | Layout |
|---|---|
| book | Default A4, 12pt Latin Modern, 22mm sides, each lesson on a new page |
| textbook | Book with fresh lesson pages and section-based equation numbers |
| compact | A4, 11pt, tighter paragraph and line spacing, 25mm sides |
| print | A4, extra binding and bottom clearance, black links, greyscale-safe code |
| mobile | A5, 11pt, narrower margins and reduced title sizes |
| one-page | Use the separate sheet command for supplied plain text, landscape A4 and two columns |

YAML guides start Lesson 1 on a fresh page. Book, print and textbook also start each subsequent lesson on a fresh page. Mobile and compact let later lessons flow. Compact YAML guides with up to six chapters combine contents with the introduction when both fit on page one. If they overflow, the builder retries once with dedicated contents. Hand-authored TeX can use the existing layout commands directly.

Use short running titles. For a school audience adjust prerequisites, vocabulary and worked examples. For interview revision prioritise explanations, trade-offs and mistakes. A one-page conversion has no front matter and must fit the limit. Check the raster image before delivery. Check print contrast on paper. Colour figures are retained.

Keep the default book typography for full learning guides. Use the shared commands for definitions, goals, misconceptions and summaries. The studytheorem and studyproof environments support mathematical arguments. Use studyglossary and studyreading to introduce terms and further reading.

Profiles adjust the shared style by pattern and fail loudly if a token stops matching, so a profile can never silently fall back to book geometry.
