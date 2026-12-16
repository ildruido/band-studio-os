# BS-007 test kit (throwaway)

Run in an empty scratch folder: `bash make-test-certs.sh` (test-only certificate chain, never commit keys), make `art.png` and `art.jpg`, then `python embed-xmp.py`, `python sign-c2pa.py`, `python xmp-then-c2pa.py`, `node reencode.mjs` (needs `sharp`) and `python check.py <files>`. Needs `pip install c2pa-python pillow`. Paths inside the scripts point at `/tmp/c2`; adjust. Written for a one-off test, not product code.
