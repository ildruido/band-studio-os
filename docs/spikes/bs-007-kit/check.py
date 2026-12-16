import sys,json,c2pa
def chk(f):
    b=open(f,"rb").read()
    xmp=b"trainedAlgorithmicMedia" in b and b"DigitalSourceType" in b
    mime={"png":"image/png","jpg":"image/jpeg","jpeg":"image/jpeg","pdf":"application/pdf","webp":"image/webp"}[f.rsplit(".",1)[1]]
    try:
        with open(f,"rb") as s:
            j=json.loads(c2pa.Reader(mime,s).json()); c=j.get("validation_state")
    except Exception as e: c="none"
    return f"{f:28s} XMP/IPTC:{'yes' if xmp else 'NO ':3s}  C2PA:{c}"
for f in sys.argv[1:]: print(chk(f))
