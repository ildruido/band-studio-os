# Web app API contract

The fixed contract between the server (`server/`), the web build and the page. Changing it means updating this file in the same PR.

The page never calls these routes directly. It goes through the interfaces in `src/platform/` (`Platform`: `db`, `downloads`, plus what modules add, e.g. `user` from `user` and `sample` from `ai`). The artifact adapter wraps `window.claude`; the web adapter (`src/platform/web.ts`, with module providers in `src/platform/web-providers/`) wraps `/api/*` and returns the same shapes, so stores and error branches do not change.

## Conventions

- Same origin: the server serves the site and `/api/*` together, so no CORS.
- JSON bodies, UTF-8. Request size limit 64 KB (documents).
- **Sign-in mode** (`SIGN_IN_MODE`, from the App profile's access model): `invite` (accounts only by invite; also what an absent setting means), `open` (anyone can create an account) or `none` (no accounts at all). An unknown value stops the server; start-up logs the mode, and `/api/health` reports it.
- With `invite` or `open`, auth is a secure HttpOnly session cookie. Every route except `/api/health`, `/api/auth/*` and invite redemption needs it; without it: `401 {"error":{"code":"unauthenticated"}}`.
- With `none` there is no `/api/auth/*` (it answers like any unknown route) and no cookie: every visitor reaches `shared/...` documents, and per-person paths are refused (`403 not_granted`).
- Errors: `{"error":{"code":"<code>","message":"<text>"}}`. The codes are the ones the page already branches on (`DbError.code`, `SampleError.code`), so the existing messages keep working.
- **Too large:** a body over a route's limit is `413` with code `invalid_argument` (most routes: "request too large") or `too_large` (reference-image upload: "that image is too large"). Limits: 64 KB for documents, 16 KB for saving an identity, 4 KB for bands, 1.5 MB for an identity image.
- **`404 not_found`:** an id that does not exist, and an id that belongs to another band, answer the same, so a stranger cannot tell which ids are real (images, campaigns, reviews, exports).
- **`429 rate_limited`:** too many requests (the per-person limiter also sends `Retry-After`, in seconds). Identity writes are limited to 60 a minute per band.
- No prompt or answer text in server logs.

## Auth

| Route                                                  | Does                                                                                                                                                                                                                |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/signup` `{invite, email, password}`    | Redeems an invite, creates the account, signs in. With `open`: `{email, password}`, no invite needed (any `invite` is ignored); 5 new accounts per address per hour, then `429`.                                    |
| `POST /api/auth/login` `{email, password}`             | Signs in. Rate limited. A disabled account with the right password is `403 not_granted`.                                                                                                                            |
| `POST /api/auth/logout`                                | Ends the session.                                                                                                                                                                                                   |
| `POST /api/auth/change-password` `{current, password}` | Signed-in only. Checks `current`, sets the new password, ends every other session of the account (this one stays). `204`; wrong current is `403 not_granted`; 5 wrong tries per account per 15 minutes, then `429`. |
| `GET /api/auth/me`                                     | `{userId, email}` or 401. Feeds `Platform.user()` when the app has the `user` module (`id()` returns `userId`).                                                                                                     |

Details: invite links look like `<site>/#/invite/<token>` (one use, 7 days); the page reads the token and posts it as `invite`. Passwords are 10 to 200 characters. The session cookie is `band-studio-os-session` (HttpOnly, Secure, SameSite=Lax); `signup` and `login` answer `{userId, email}` and set it, `logout` answers `204`. A wrong email or password is `401 unauthenticated` (same answer for both); too many attempts is `429 rate_limited`; an invalid invite, bad email, short password or taken email is `400 invalid_argument`. Cross-site posts (an `Origin` that is not this host) are `403`.

Invites, password resets and disabling an account are an admin command on the server (`server/README.md`), not routes.

## Documents (`Platform.db`)

Same paths and shapes as the artifact `db`. A path is a slash-separated list of segments: even count = document, odd count = collection.

| Route                                                                                  | Does                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/db/doc?path=`                                                                | `{exists, data}`                                                                                                                                                                                                                                                             |
| `PUT /api/db/doc?path=` body `{data}`                                                  | Replace the document (`data` is an object, up to 64 KB). `204`.                                                                                                                                                                                                              |
| `DELETE /api/db/doc?path=`                                                             | Delete it (no error if missing). `204`.                                                                                                                                                                                                                                      |
| `POST /api/db/query` `{path, where?:[{field,op,value}], orderBy?:{field,dir}, limit?}` | `{docs:[{id, data}]}`; `limit` 1 to 1000 (default 1000). Direct children of the collection only; operators `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `array-contains`; at most 5 `where` clauses; documents missing a filtered or ordered field are left out; ties sort by id. |

Paths in use: `data/users/<userId>/...` for each person's own documents (not with `none`), and `shared/...` for documents every signed-in person may read and write (with `none`: every visitor, so anyone on the internet). Add the app's own paths here as it grows.

`data/users/<userId>/...` is only reachable by that user; a mismatch is `403 not_granted`. Error codes the page handles (the web adapter maps server failures onto these; anything else gets the page's generic message): `not_granted`, `quota_exceeded`, `invalid_argument`, `resource_exhausted`, `revoked`, `transform_error`, `capability_disabled`, `capability_removed`.

## Bands (`/api/bands`, server module `bands`)

One account owns one band, made the first time the account asks for it. The band always comes from the session, never from the request, so a band cannot reach another band's rows. Every band-owned table has a `band_id` and every query filters on it.

| Route                 | Does                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------ |
| `GET /api/bands/me`   | `{id, name}` of the caller's band (`name` is empty until set).                       |
| `PUT /api/bands/me`   | `{name}` 1 to 80 characters; `400 invalid_argument` otherwise. Answers `{id, name}`. |
| `GET /api/bands/<id>` | The caller's own band; any other id is `404` (no leak).                              |

Deleting an account (admin `delete-user`) deletes its band and jobs. The `jobs` table (D-063) is created here for BS-012 onward.

## Identity (`/api/identity`, server module `identity`)

The signed-in driver's band identity. Every route works on the caller's own band (from the session); another band's image id is `404 not_found`.

| Route                              | Does                                                                                                                                                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/identity`                | `{version, name, genres[], grit, never[], images[{id, credit, url}], limits}`. `version` is 0 until the first save.                                                                                       |
| `PUT /api/identity`                | `{name, genres[], grit, never[]}`: name 1 to 80 characters, up to 8 genres, `grit` a whole number 1 to 5, up to 12 never-items. Also sets the band name. Answers the same shape as GET; `400` with `invalid_name`, `invalid_genres`, `invalid_grit` or `invalid_never`. |
| `POST /api/identity/images`        | Body is the image bytes (JPEG, PNG or WebP, up to 1.5 MB, checked by content). Headers `x-rights-confirmed: yes` (required, D-044) and optional `x-credit` (URL-encoded, up to 100). `409 limit_reached` on a sixth, `413`, `415`, `400 rights_required`. `201` with the GET shape. |
| `GET /api/identity/images/:id`     | The image, for the owning band only.                                                                                                                                                                      |
| `DELETE /api/identity/images/:id`  | Removes it. Answers the GET shape; another band's id is `404`.                                                                                                                                                                        |

`version` goes up by one each time a save, an added image or a removed image changes the identity (name, genres, grit, never list or image set); a save that changes nothing keeps it. Every version keeps a snapshot (`band_identity_versions`), and `currentIdentity(pool, bandId)` in `server/src/modules/identity.ts` gives later modules the version and inputs to record with a generation.

## Campaigns (`/api/campaigns`, server module `campaigns`)

A gig is saved as a campaign of the caller's band (stage `pre-gig`; `post-gig` comes later). Same scoping as bands: another band's id answers `404`.

| Route                     | Does                                                                                                                       |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/campaigns`      | `{campaigns: [...]}`, newest gig date first.                                                                               |
| `POST /api/campaigns`     | Body `{venue, city, date (YYYY-MM-DD), time (HH:MM), ticketUrl, ticketPrice, supportActs[], message}`. `201` with the gig. |
| `GET /api/campaigns/<id>` | One gig.                                                                                                                   |
| `PUT /api/campaigns/<id>` | Same body as POST. `409 gig_locked` once `pack_started_at` is set (BS-013 sets it).                                        |

Required: venue, city, date, time, message, and a ticket link or a price. A bad form is `400 invalid_argument` with `error.fields: [{field, code}]` listing every problem at once (`code`: `missing`, `invalid`, `too_long`, `past`; `field` `ticket` means neither link nor price). Nothing is saved on a `400`. Each gig carries `locked`.

## Reviews (`/api/reviews`, server module `reviews`)

Private review links (BS-015) and bandmate answers (BS-016). Two public routes, the rest need sign-in and the caller's own band (another band's ids answer `404`).

| Route | Does |
| --- | --- |
| `POST /api/reviews/open` | **No sign-in.** Body `{token, reviewer?}` (2 KB limit). `200 {band, gig:{venue,city,date,time}, assets:[{id,kind,label}], mine:{<assetId>:"approve"|"veto"}}` (`mine` is that first name's earlier answers). An unknown, malformed, expired or revoked token is always `410 link_unavailable` with no data. 60 requests a minute per address, then `429`. `no-store` and `X-Robots-Tag: noindex`. |
| `POST /api/reviews/decide` | **No sign-in.** Body `{token, reviewer, assetId, decision:"approve"|"veto", reason?}`. First name 1 to 40 characters; `reason` only kept for a veto, optional (D-061), 140 characters at most. One answer per first name (any case) per asset, the newest wins. `200 {ok,decision}`; dead link `410`; unknown asset of this gig `404`; bad input `400`. A changed answer writes an `asset_approved` or `asset_vetoed` event (no name, no reason). Shares the 60 a minute limit with `open`. Never blocks anything (D-057). |
| `GET /api/reviews/campaigns/<id>` | `{links:[{id,createdAt,expiresAt,revokedAt,status}], decisions:[{reviewer,assetId,assetLabel,decision,reason,decidedAt}]}`. Never contains a token. |
| `POST /api/reviews/campaigns/<id>/links` | Makes a link: `201` with the link and its `token` (shown this once; only the SHA-256 is stored). Valid 30 days. A gig can have several. |
| `POST /api/reviews/links/<id>/revoke` | Turns it off at once. |

The page address is `<site>/#/review/<token>` (the token after `#` is not sent in a page request). Assets (`campaign_assets`: id, campaign, kind, label) are the smallest shape review needs; generation adds its own columns to it.

## Exports (`/api/exports`, server module `exports`)

The ready-to-post folder for one gig (BS-017). Needs sign-in and the caller's own band (another band's gig answers `404`). It always works, whatever bandmates answered (D-057, D-069).

| Route | Does |
| --- | --- |
| `GET /api/exports/campaigns/<id>` | `{assets, shippable, approved, vetoed, notReviewed, needsWarning, items:[{id,label,kind,format,hasFile,status,approvedBy,vetoes}]}`. `status` is `approved` (someone approved, nobody vetoed), `vetoed` (anyone vetoed) or `not_reviewed`. `needsWarning` is true when any asset is not approved: the page shows one plain warning first, which the driver dismisses. |
| `GET /api/exports/campaigns/<id>/download?lang=en\|it` | A `.zip`: one folder with `images/`, `print/` (PDFs), `captions.txt`, `schedule.txt` and `description.txt` (each asset: file, kind, format, approval, caption, suggested post, "Made with AI"). Every AI file is marked as its last step (XMP/IPTC then signed C2PA, BS-020). `409 nothing_to_export` when no asset has a file yet; `500 export_failed` if signing fails (in production a missing certificate fails closed). Logs a `campaign_exported` event. |

Assets live in `campaign_assets` (BS-016); BS-017 added `format`, `mime`, `file`, `caption`, `ai_source_type`, `ai_provider` and `made_on` for the generation items to fill. Files sit in the row for now. One export builds at a time per process (the work runs in a worker thread).

## Events and AI allowance (`/api/events`, server module `events`)

Events and AI cost entries are written by the server (no route writes them). Admin commands `metrics [YYYY-MM]`, `ai-caps` and `set-ai-cap` read and set them.

- `GET /api/events/allowance`: the signed-in band's AI allowance for this calendar month (UTC): `{ blocked, reason, usedEur, limitEur, remainingEur, resetsOn }`. `reason` is `null`, `"band_allowance"` (the band used its own allowance, or less than one call's estimate is left) or `"global_cap"` (AI is paused for everyone; no global figures are shown). 401 when not signed in.

## AI (`Platform.sample`)

Not part of the web pack: an app that uses AI adds the `ai-web` module (`.claude/packs/ai-web/STACK.md` has the `/api/ai` contract). Without it every `/api/ai/*` route answers like any unknown route.

## The site and its headers

The server also serves the web build (`npm run build:web`, folder `dist-web`, set with `WEB_DIR`): `index.html`, hashed files under `/assets/` (cached for a year), and any other built files (including `.wasm`, served as `application/wasm`). Any other path without a file extension gets `index.html` (so `/#/invite/<token>` and refreshes work); a missing file is `404`.

Every response carries: `Content-Security-Policy` (`default-src 'self'`; scripts `'self'`, never `unsafe-eval` (an app that compiles WebAssembly adds `'wasm-unsafe-eval'` in `server/src/web.ts`); workers `'self'`; styles from `'self'` and Google Fonts, element `style` attributes allowed; fonts from Google Fonts; `connect-src 'self'`; no framing, no `<object>`, no `<base>`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, a `Permissions-Policy` (camera, geolocation, payment and microphone off), and `Strict-Transport-Security` when served over HTTPS. `/api/*` also sends `Cache-Control: no-store`.

Limits: request bodies 64 KB (documents); per signed-in person (with `none`: per address) 600 document requests per minute, over which the answer is `429 rate_limited` (with `Retry-After`); sign-in attempts as described under Auth.

## Health

`GET /api/health` returns `{ok:true, version, signIn}` with no auth and no database detail; `signIn` is the sign-in mode, which the page reads to show (or skip) the sign-in screen. A server that doesn't say is taken as `invite`.
