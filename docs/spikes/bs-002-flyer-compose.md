# BS-002 Spike 2: flyer compose test

To rerun: `npm i satori @resvg/resvg-js pdfkit svg-to-pdfkit pdf-lib @pdf-lib/fontkit sharp` in an empty folder next to the scripts in [bs-002-code/](bs-002-code/) (font paths inside are for Debian: Inter and Liberation).

Question (architecture handoff, section 8, spike 2): can we compose a phone flyer, a 9:16 story and A4/A3 print files with real Italian text on a small server?

**Answer: yes, with one caution on memory.** Code is throwaway, in [bs-002-code/](bs-002-code/). Run on a 4-core Linux box, Node 22; "small instance" numbers use one pinned core (`taskset -c 0`). Not run on Render itself.

## What was built
One layout (art plus text, Inter font) written once in Satori, then used for every output:

| Output | Route | Time (one core) | Result |
| --- | --- | --- | --- |
| Feed 1080x1350 PNG | Satori to SVG, resvg to PNG | ~0.5 s | Sharp; accents correct (Perché Nò Più, Città, Sull’Onda, €, Maré) |
| Story 1080x1920 PNG | same | ~0.5 s | same |
| A4 and A3 PDF, **route A** | Satori SVG (text becomes vector outlines) to pdfkit | ~0.2 s each | Vector text, sharp at any size. Text is not selectable, which is fine for print |
| A4 and A3 PDF, **route B** | pdf-lib with an embedded font and the art as an image | ~0.45-0.65 s each | Real selectable text. Needs a TrueType font: an OpenType/CFF font (Inter .otf) produced PDFs that poppler flagged as invalid font data, Liberation Sans (TTF) was clean |

Italian accents, the euro sign and the typographic apostrophe came out correctly on every route (checked by eye, and PDF text extraction on route B).

## Print route
**Route A (Satori SVG to PDF).** Same template as the phone flyer, so the story, feed and print always match, and it is the faster one. Route B is the fallback if a printer wants live fonts. One caution: A4 and A3 use the same 1080-wide layout scaled up, so text stays crisp but the template must be designed in proportions, not pixels.

## Lowest art resolution at A3 (297 x 420 mm)
Judged on crops at 150 dpi of the A3 PDF, with synthetic **square** art that the template scales to cover the page height (so only about 70% of the art's width lands on the page):

| Square art tested | Effective ppi on the A3 page | Look |
| --- | --- | --- |
| 1024 px | ~62 | Visibly soft |
| 1536 px | ~93 | Acceptable for a poster seen from a distance |
| 2048 px | ~124 | Good |

**Floor: about 90 ppi at A3, which is roughly 1100 px wide by 1550 px tall of visible art; aim for 125 ppi or more (about 1470 x 2080 px).** In practice: ask providers for 2048 px or more on the long side and crop to portrait for print. Caveat: synthetic geometric art, so re-check on real art from the BS-001 winner.

## Memory and time on a small instance
- Peak RSS for one full pack (feed, story, A4, A3 and the two route-B PDFs): ~380 MB.
- 20 renders in a row: 460-510 MB peak, creeping up (native buffers, not the JS heap: capping the JS heap changed nothing; `MALLOC_ARENA_MAX=2` trimmed ~40 MB).
- Node alone after loading the libraries: ~120 MB.
- **A 512 MB plan is too tight** once the web server and Postgres client share the process. Use a 1 GB plan (or higher; costs more each month), or render in a short-lived child process that exits after each pack (a fresh process peaks at ~380 MB and gives memory back).
- Time per full pack on one core: about 2.5-3 s with route A only, about 3.5 s with all outputs. Well inside the 60-second first-asset target.

## Off the request path
Rendering ran in a worker thread while the main thread measured event-loop stalls every 10 ms: worst stall 39 ms with the worker, 50 ms rendering inline (20 renders in both). The renders are short enough that inline stalls are small too, so the worker is a safety margin and a memory-isolation point, not a big measured win at this size. Total time was about 6% longer with the worker (6.6 s vs 6.2 s for 20 renders). Peak RSS with the worker was higher (580 MB vs 481 MB: two heaps).

## Acceptance criteria
- [x] Feed, 9:16 story, A4 and A3 with sharp, correct Italian text.
- [x] Peak memory and seconds per render, print route named, lowest A3 art resolution stated (on synthetic art).
- [x] Rendering runs in a worker thread; main-loop timer lag stayed under 40 ms. (Measured as timer lag, not with a real HTTP request.)

## Not verified
- Not run on Render (numbers are a pinned core on a dev box, so real CPU may be slower).
- Real AI art not used; the resolution floor needs a re-check on BS-001's winning provider.
- No real print proof; vector text is correct in a PDF viewer only.
- Bleed, crop marks and CMYK were not tried.
- Only Inter (Latin) was tried; the band's own brand fonts and non-Latin names were not.

## Proposed follow-ups (for the coordinator to assign ids)
1. Choose the production instance size (1 GB or more, or child-process rendering) before the first pilot band.
2. Re-run the A3 resolution check on real art from the BS-001 winner and ask for a real print proof.
3. Build the shared flyer template (proportional layout, brand font loading, long band-name wrapping).
