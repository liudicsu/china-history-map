# fetch-frozen

Committed, pin-matching bytes for default `npm run data:fetch` sources other than
Wikisource (see `data-src/wikisource-frozen/` from TR-132).

When the Actions `data-raw` cache misses, fetchers copy from here into `data-raw/`
only if each file’s SHA-256 (and byte length) matches the hard pin. A mismatch
fails the fetch without downloading. Missing files fall through to HTTP.

| Subdir                    | Source                                       | License note             |
| ------------------------- | -------------------------------------------- | ------------------------ |
| `ddbc/`                   | DILA Authority-Databases SQL @ pinned commit | upstream terms; SQL only |
| `naturalearth/v5.1.1/`    | Natural Earth v5.1.1 geojson                 | Public Domain            |
| `geoboundaries/CHN-ADM2/` | geoBoundaries CHN ADM2 release files         | PDDL-1.0                 |

**CHGIS V6 is not frozen here.** `ARCHIVE.json` notes 不对外分发 / personal academic
use. CI still uses the dedicated Actions cache for `data-raw/chgis-v6` (keyed on
that archive only) and may download from Harvard Dataverse when that cache misses.
An optional private seed path `chgis-v6/` is recognized by the fetcher but must
not be committed to this public repository.
