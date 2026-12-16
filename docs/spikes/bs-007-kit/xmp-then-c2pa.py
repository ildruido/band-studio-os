import json,c2pa,time
chain=open("chain.pem").read().encode(); key=open("leaf.key").read().encode()
info=c2pa.C2paSignerInfo(c2pa.C2paSigningAlg.ES256, chain, key, None)
man={"claim_generator_info":[{"name":"BandStudioOS-spike","version":"0.0"}],"assertions":[{"label":"c2pa.actions.v2","data":{"actions":[{"action":"c2pa.created","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"}]}}]}
for src,mime,out in (("xmp.png","image/png","both.png"),("xmp.jpg","image/jpeg","both.jpg"),("xmp.pdf","application/pdf","both.pdf")):
    t=time.time()
    try:
        b=c2pa.Builder(json.dumps(man))
        with c2pa.Signer.from_info(info) as s, open(src,"rb") as a, open(out,"w+b") as d: b.sign(s,mime,a,d)
        print(out,"signed in %.0f ms"%((time.time()-t)*1000))
    except Exception as e: print(out,"FAILED",str(e)[:100])
