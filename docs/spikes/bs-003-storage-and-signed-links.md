# Spike BS-003: storage and signed links

Status: **partly done.** The desk part is finished from Cloudflare's own docs (read 2026-12-16). The live part (real R2 bucket, iPhone, Android, size-limit test) is **not done**: it needs an R2 bucket and token only the Admin can create, and two phones. A ready test kit is in [bs-003-kit/](bs-003-kit/).

## Findings

| Question | Answer | Evidence |
| --- | --- | --- |
| Is an EU option available? | Yes. A bucket can be created with jurisdiction `eu`; endpoint is `https://<account>.eu.r2.cloudflarestorage.com`. The jurisdiction cannot be changed after creation. | Cloudflare docs, "Data location" |
| Do signed links work? | Yes for GET, HEAD, PUT, DELETE, valid 1 second to 7 days. They only work on the S3 domain, not on a custom domain. | Docs, "Presigned URLs" |
| Can the upload size be capped? | **Not by a documented rule.** R2 does not support POST form uploads, so S3's size-range condition is not available. Whether R2 refuses a body that differs from a signed `Content-Length` is unconfirmed (only a community comment says it does). | Docs, "Presigned URLs"; community posts |
| Browser security policy (CORS)? | Needed: without a bucket CORS rule, browser uploads fail even with a valid link. The kit includes the rule. | Docs, "CORS" |
| Free tier for the EU option? | Free tier is 10 GB-month storage, 1M writes, 10M reads a month, free downloads. The pricing page lists no exclusion for the EU jurisdiction; not confirmed on a real account. | Docs, "Pricing" |
| Cost at pilot size | Beyond free: $0.015 per GB-month today, $0.0185 for new subscriptions from 2027-01-01; writes $4.50 per million, reads $0.36 per million. Example: 20 pilot bands at about 0.5 GB each is 10 GB: inside the free tier, 0 EUR. 100 bands (50 GB): about $0.75 a month. Fits the 13-18 EUR fixed budget with room to spare. | Docs, "Pricing"; our arithmetic |
| iPhone and Android? | **Not tested.** | n/a |

## Recommended design (technical, no product impact)

1. Store files in an EU R2 bucket; the app hands out short signed links (5 minutes) for upload and download.
2. Do not rely on R2 to enforce size. The app signs only for sizes up to the limit (a request over the limit gets no link), **and** checks the real size with a HEAD call after the upload and deletes anything oversize. This works whatever the live test shows.
3. If the live test shows phones fail on direct upload, fall back to uploading through our server (streamed, with a hard body-size limit). At 5 MB per image and pilot volume this is cheap and safe; the cost is server bandwidth and memory.
4. Client note: the newer AWS SDK adds a checksum that breaks R2 uploads unless `requestChecksumCalculation: 'WHEN_REQUIRED'` is set (already in the kit).

## What is left (needs the Admin and two phones)

Admin steps, about 10 minutes: create an R2 bucket with jurisdiction EU; create an API token with Object Read & Write for that bucket; paste `bs-003-kit/cors.json` under the bucket's CORS policy. Then run the kit ([README](bs-003-kit/README.md)) and open it on an iPhone and an Android phone with a ~5 MB photo. Pass means: right-size upload works and downloads back identical; wrong-size upload is refused (if not refused, design point 2 covers it).

## Not verified

No live R2 call, no phone test, EU free tier not checked on a real account, the kit's page was not run in a browser (the signing part was run locally with fake keys and returns correct links and refuses an oversize request).
