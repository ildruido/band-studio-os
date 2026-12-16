# BS-003 test kit (throwaway)
Run on a machine on the same wifi as the phones, with an EU R2 bucket and an API token (Object Read & Write):
1. `npm install`
2. Set CORS on the bucket: dashboard > bucket > Settings > CORS policy > paste `cors.json`.
3. `R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=... node server.mjs`
4. On each phone open `http://<machine-ip>:8787`, pick a ~5 MB photo, tap Run, send the output back.
Expected: A = PUT 200, GET 200, bytes equal, hash match. B = PUT refused (403) if R2 enforces the signed length.
