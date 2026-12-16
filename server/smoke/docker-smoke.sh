#!/usr/bin/env bash
# BS-054: build the production image and check it. Run from the repository root:
#   bash server/smoke/docker-smoke.sh
# Needs docker and openssl on the host. In a sandbox whose containers cannot reach the internet,
# build the image yourself first and run with SKIP_BUILD=1 IMAGE=<name>.
set -euo pipefail
IMAGE=${IMAGE:-band-studio-os-smoke}
HERE=$(cd "$(dirname "$0")" && pwd)
[ "${SKIP_BUILD:-}" = 1 ] || docker build -f server/Dockerfile -t "$IMAGE" .

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
# A throwaway test certificate, like the one BS-056 puts in Render (D-068). Never kept.
( cd "$tmp"
  openssl ecparam -name prime256v1 -genkey -noout -out ca.key
  openssl req -x509 -new -key ca.key -sha256 -days 2 -subj "/CN=smoke ca" \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" -addext "subjectKeyIdentifier=hash" -out ca.pem
  openssl ecparam -name prime256v1 -genkey -noout -out leaf.ec.key
  openssl pkcs8 -topk8 -nocrypt -in leaf.ec.key -out leaf.key
  openssl req -new -key leaf.key -subj "/CN=smoke signer" -out leaf.csr
  printf 'basicConstraints=CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=emailProtection\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid\n' > ext.cnf
  openssl x509 -req -in leaf.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 2 -sha256 -extfile ext.cnf -out leaf.pem 2>/dev/null
  cat leaf.pem ca.pem > chain.pem )

run=(docker run --rm -v "$HERE:/smoke:ro" --entrypoint node)
echo "== without the native C2PA library"
"${run[@]}" --mount type=tmpfs,destination=/app/node_modules/@contentauth "$IMAGE" /smoke/docker-smoke.mjs no-c2pa
echo "== full image, production mode"
"${run[@]}" -e NODE_ENV=production -e "C2PA_CERT_CHAIN_PEM=$(cat "$tmp/chain.pem")" \
  -e "C2PA_PRIVATE_KEY_PEM=$(cat "$tmp/leaf.key")" "$IMAGE" /smoke/docker-smoke.mjs full
echo "docker smoke check passed"
