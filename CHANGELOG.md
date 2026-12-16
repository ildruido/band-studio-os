# Changelog

## Unreleased

### Changed

- The server now starts even on a machine where the signing library for "made with AI" marks cannot load; only exporting AI images needs it. A new `server/smoke/docker-smoke.sh` checks the production image (fonts, flyer, marked PNG) (BS-054).
- The reference-image sentence now says plainly that fans, crowds, minors and other people's artwork are not allowed (English and Italian); renaming the band now counts as a new identity version; the identity screens have a request limit per band (BS-048).

### Added

- If the export download fails (server error or lost signal), the driver now sees a plain message in English or Italian on the export page and can tap Download again, instead of the browser's error page (BS-053).
- When the monthly AI allowance (the band's own, or the global pause) stops a request, the driver now gets one plain message in English or Italian saying which limit it was and when it resets, and the allowance reports "blocked" as soon as less than one call's cost is left, instead of failing at the first call. The message is ready; the screens that ask for AI (BS-012 to BS-014) will show it (BS-051).
- The driver can export a gig as one downloadable folder: images, print PDFs, a captions file, a suggested posting schedule and a description file listing each asset with its format, caption, schedule, approval and "made with AI" flag, in English or Italian. It always works, whatever bandmates answered: if something is vetoed or not yet reviewed, one plain warning shows first ("Export anyway"), and the description marks those assets as NOT APPROVED. Every AI image and PDF is marked as made with AI as the very last step (BS-017). Nothing can be exported until the pack feature (BS-013) makes the files.
- A bandmate who opens a review link gives their first name once, then approves each asset with one tap, or says No with two taps (four quick reasons or a few typed words, all optional). They can change their answer, and the screen says what No does. The driver sees each answer with the reason, and nothing is ever blocked (BS-016).
- Exported AI images are now marked as made with AI: a machine-readable "digital source type" note plus a signed content credential, written as the very last export step, and the export description lists each AI asset with its provider and date, in English or Italian. Band photos with no AI step are left untouched. The marking code and its tests are in; the export bundle (BS-017) will call it (BS-020).

- One flyer template now makes the feed post, the 9:16 story and the A4 and A3 print files from the same layout, so they always match. Very long band names, venues and details shrink or wrap and stay on the page, and Italian accents, the euro sign and the curly apostrophe print correctly. It works on stand-in art for now; the pack feature (BS-013) will call it (BS-035).
- The driver can share a gig for review: a private link per gig, valid 30 days, that bandmates open with no account. The driver can make several, copy one, turn it off at once, and sees who approved or vetoed and when. A link that is wrong, expired or turned off shows one clear message and no data. (BS-015).
- Every main step (campaign started, asset generated, approved, vetoed, regenerated, exported) now leaves an event with ids and counts only, and every AI call leaves a cost entry. Monthly AI caps per band and for everyone block further calls once reached, and the driver can see why. Ale can read exported campaigns per month, AI cost per exported campaign, reviewer response, override rate and assets kept without regenerating (`metrics` admin command) (BS-018).
- The driver can switch the app between English and Italian with one tap at the top of the page. The choice is remembered on that device; the first visit follows the phone's language (BS-019).
- The driver can enter a gig (venue, city, date, time, ticket link or price, support acts and a one-line message), see it in a list and edit it until its pack is generated. A form with something missing names what is missing and saves nothing (BS-011).
- Invited drivers now own one band, kept apart from every other band (BS-009). The sign-in screen text moved out of the code into English and Italian files, so both languages fit.
- The driver can describe the band once: name, genres, a Grit setting from 1 to 5, a "never like this" list and up to five reference images (shrunk on the phone, with a rights confirmation and optional credit). It can be edited later, and each change gets an identity version number that later generations will record (BS-010).
