# wikisource-frozen

Committed stripped text for every page pinned in `data-src/wikisource-books.yaml`.

`scripts/fetch/wikisource.ts` copies a page from here into `data-raw/wikisource/` when the
CI/local cache misses, as long as the file SHA-256 matches the pin. That keeps
`npm run data:fetch` (and tag-triggered Pages) from depending on live MediaWiki
`action=parse` HTML, which can drift when templates/skins change for a fixed oldid.

Do not edit these files by hand to “make a hash pass.” After changing a revid or
`stripHtml`, regenerate with `npm run data:pin-sha -- --fresh`, fetch with
`shaPolicy: require`, then refresh this tree from the resulting `data-raw/wikisource/`.
