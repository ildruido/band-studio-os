import json, c2pa, sys
chain=open("chain.pem").read().encode(); key=open("leaf.key").read().encode()
info=c2pa.C2paSignerInfo(c2pa.C2paSigningAlg.ES256, chain, key, None)
for ext in ("png","jpg"):
    manifest={"claim_generator_info":[{"name":"BandStudioOS-spike","version":"0.0"}],
     "title":"flyer."+ext,
     "assertions":[{"label":"c2pa.actions.v2","data":{"actions":[{"action":"c2pa.created","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia","softwareAgent":{"name":"BandStudioOS composer"}}]}}]}
    b=c2pa.Builder(json.dumps(manifest))
    with c2pa.Signer.from_info(info) as s:
        b.sign_file("art."+ext,"signed."+ext,s) if False else None
        mime={"png":"image/png","jpg":"image/jpeg"}[ext]
        with open("art."+ext,"rb") as src, open("signed."+ext,"w+b") as dst:
            b.sign(s,mime,src,dst)
    print(ext,"signed")
