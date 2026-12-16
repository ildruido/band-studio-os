// Throwaway spike kit for BS-003. Not product code.
// Env: R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET [PORT] [MAX_BYTES]
import http from "node:http";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
const {
  R2_ACCOUNT_ID: acc,
  R2_ACCESS_KEY_ID: accessKeyId,
  R2_SECRET_ACCESS_KEY: secretAccessKey,
  R2_BUCKET: Bucket,
} = process.env;
const MAX = Number(process.env.MAX_BYTES || 5 * 1024 * 1024);
const s3 = new S3Client({
  region: "auto",
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
  endpoint: `https://${acc}.eu.r2.cloudflarestorage.com`,
  credentials: { accessKeyId, secretAccessKey },
});
const page = `<!doctype html><meta name=viewport content="width=device-width"><body style="font:16px sans-serif;padding:1em">
<h3>BS-003 storage test</h3><input id=f type=file accept="image/*"><button id=go>Run</button><pre id=out></pre><script>
const out=document.getElementById('out'),log=m=>out.textContent+=m+'\\n';
async function sha(b){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,12)}
go.onclick=async()=>{out.textContent='';const file=f.files[0];if(!file)return log('pick a file');
log(navigator.userAgent);log('size '+file.size);const buf=await file.arrayBuffer();const h=await sha(buf);
// Case A: sign for the real size, upload the real file.  Case B: sign for 1000 bytes, send the real file (must be refused).
for(const [name,declared] of [['A right size',file.size],['B wrong size',1000]]){
 const s=await (await fetch('/sign',{method:'POST',body:JSON.stringify({size:declared,type:file.type})})).json();
 if(s.error){log(name+': server refused to sign: '+s.error);continue}
 try{const r=await fetch(s.put,{method:'PUT',headers:{'content-type':file.type},body:buf});log(name+': PUT status '+r.status);
  if(r.ok){const g=await fetch(s.get);const b=await g.arrayBuffer();log(name+': GET '+g.status+' bytes '+b.byteLength+' hash match '+((await sha(b))===h))}}
 catch(e){log(name+': PUT blocked in browser (CORS or network): '+e)}}
log('done')};</script>`;
http
  .createServer(async (req, res) => {
    if (req.method === "POST" && req.url === "/sign") {
      let body = "";
      for await (const c of req) body += c;
      const { size, type } = JSON.parse(body);
      if (!(size > 0 && size <= MAX)) {
        res.end(JSON.stringify({ error: "too big (limit " + MAX + ")" }));
        return;
      }
      const Key = "spike/" + Date.now() + "-" + size;
      const put = await getSignedUrl(
        s3,
        new PutObjectCommand({ Bucket, Key, ContentType: type, ContentLength: size }),
        { expiresIn: 300, unhoistableHeaders: new Set(["content-length"]) },
      );
      const get = await getSignedUrl(s3, new GetObjectCommand({ Bucket, Key }), { expiresIn: 300 });
      res.end(JSON.stringify({ put, get }));
      return;
    }
    res.setHeader("content-type", "text/html");
    res.end(page);
  })
  .listen(process.env.PORT || 8787, "0.0.0.0", () =>
    console.log("open http://<this-machine-ip>:" + (process.env.PORT || 8787)),
  );
