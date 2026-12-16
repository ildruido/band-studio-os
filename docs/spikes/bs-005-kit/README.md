# BS-005 test kit (throwaway)

`server.mjs` is a zero-dependency review-link demo: random 32-byte token, only its SHA-256 stored, name asked once, OK / No per asset, clear messages for expired, revoked or unknown links.

- Emulated run (no phones): `node run-emulated.mjs` (needs `playwright`; the repo has it).
- Real phones: on a machine on the same wifi run `node server.mjs`, open the printed URL on an iPhone and an Android phone, and follow `../bs-005-review-link-on-phones.md` ("Phone test script").
