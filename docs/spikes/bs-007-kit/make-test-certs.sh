set -e
openssl ecparam -name prime256v1 -genkey -noout -out ca.key
openssl req -x509 -new -key ca.key -sha256 -days 30 -subj "/CN=Spike Test Root/O=Spike" -out ca.pem -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" -addext "subjectKeyIdentifier=hash"
openssl ecparam -name prime256v1 -genkey -noout -out k.tmp
openssl pkcs8 -topk8 -nocrypt -in k.tmp -out leaf.key
openssl req -new -key leaf.key -subj "/CN=Spike Test Signer/O=Spike" -out leaf.csr
printf "basicConstraints=CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=emailProtection\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid\n" > ext
openssl x509 -req -in leaf.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 30 -sha256 -extfile ext -out leaf.pem
cat leaf.pem ca.pem > chain.pem
