// BS-005 throwaway kit: review link flow. Zero dependencies. Run: node server.mjs
// Tokens are random 32 bytes; only their SHA-256 is stored. In-memory store (spike only).
import http from "node:http";
import crypto from "node:crypto";

const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const store = { links: new Map(), decisions: [] }; // links keyed by token hash

export function createLink({ ttlMs = 30 * 864e5 } = {}) {
  const token = crypto.randomBytes(32).toString("base64url");
  store.links.set(sha(token), {
    expiresAt: Date.now() + ttlMs,
    revoked: false,
    campaign: "Gig at Circolo Magnolia",
  });
  return token;
}
export const revoke = (token) => {
  store.links.get(sha(token)).revoked = true;
};

const ASSETS = [
  { id: "a1", title: "Feed flyer", color: "#d7263d" },
  { id: "a2", title: "Story 9:16", color: "#1b998b" },
  { id: "a3", title: "A4 print poster", color: "#f4a261" },
];
const HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'",
};
const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { ...HEADERS, "Content-Type": type });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};

function lookup(token) {
  const l = store.links.get(sha(String(token)));
  if (!l) return { status: "unknown" };
  if (l.revoked) return { status: "revoked" };
  if (l.expiresAt < Date.now()) return { status: "expired" };
  return { status: "ok", link: l };
}
const MSG = {
  unknown: "This link does not work. Check you copied all of it, or ask the band for a new one.",
  revoked: "The band turned this link off. Ask them for a new one.",
  expired: "This link has expired. Ask the band for a new one.",
};

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>Review</title>
<style>
:root{font-family:system-ui,sans-serif}body{margin:0;background:#f6f1e7;color:#111;padding:env(safe-area-inset-top) 16px env(safe-area-inset-bottom)}
h1{font-size:20px;margin:16px 0 4px}p{margin:4px 0 12px;color:#444}
.card{background:#fff;border-radius:14px;padding:12px;margin:14px 0;box-shadow:0 1px 4px #0002}
.art{height:150px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:22px}
.row{display:flex;gap:10px;margin-top:10px}button{flex:1;min-height:52px;font-size:18px;border-radius:12px;border:0;font-weight:700;touch-action:manipulation}
.ok{background:#1b998b;color:#fff}.no{background:#fff;color:#b00020;border:2px solid #b00020}
.done{padding:14px;border-radius:12px;font-weight:700;margin-top:10px}.done.ok{background:#e1f5f2;color:#0b6b60}.done.no{background:#fde7ea;color:#b00020}
input,textarea{width:100%;box-sizing:border-box;font-size:18px;padding:12px;border-radius:10px;border:1px solid #888;margin:8px 0}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chips button{flex:none;min-height:44px;padding:0 14px;background:#eee;font-size:16px}
.sheet{position:fixed;inset:auto 0 0 0;background:#fff;padding:16px 16px calc(16px + env(safe-area-inset-bottom));border-radius:18px 18px 0 0;box-shadow:0 -4px 20px #0004}
.hide{display:none}.msg{margin-top:40vh;text-align:center;font-size:19px}
</style></head><body><div id="app"></div>
<script>
const token = location.pathname.split('/').pop();
const api = (p, o) => fetch('/api/r/' + token + p, o).then(async r => ({ status: r.status, body: await r.json() }));
const $ = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; };
const app = document.getElementById('app');
let name = localStorage.getItem('bs-name') || '';
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function main() {
  const r = await api('?name=' + encodeURIComponent(name));
  if (r.status !== 200) { app.replaceChildren($('<p class="msg" id="blocked">' + esc(r.body.message) + '</p>')); return; }
  if (!name) return askName(r.body);
  show(r.body);
}
function askName(data) {
  const el = $('<div><h1>' + esc(data.campaign) + '</h1><p>The band wants your OK. What is your first name?</p><input id="name" autocomplete="given-name" autocapitalize="words" enterkeyhint="go"><button class="ok" id="go" style="width:100%">Continue</button></div>');
  app.replaceChildren(el);
  const go = () => { const v = el.querySelector('#name').value.trim().slice(0, 40); if (!v) return; name = v; localStorage.setItem('bs-name', v); main(); };
  el.querySelector('#go').onclick = go; el.querySelector('input').addEventListener('keydown', e => e.key === 'Enter' && go());
}
function show(data) {
  const wrap = $('<div><h1>' + esc(data.campaign) + '</h1><p>Hi ' + esc(name) + '. Tap OK or No for each one.</p></div>');
  for (const a of data.assets) {
    const c = $('<div class="card" data-id="' + a.id + '"><div class="art" style="background:' + a.color + '">' + esc(a.title) + '</div><div class="slot"></div></div>');
    const slot = c.querySelector('.slot');
    const render = (d) => {
      if (d) { slot.replaceChildren($('<div class="done ' + (d.decision === 'approve' ? 'ok' : 'no') + '">' + (d.decision === 'approve' ? 'You said OK' : 'You said No') + '</div>')); return; }
      const row = $('<div class="row"><button class="ok" data-act="approve">OK</button><button class="no" data-act="veto">No</button></div>');
      row.querySelector('[data-act=approve]').onclick = async () => { await send(a.id, 'approve'); render({ decision: 'approve' }); };
      row.querySelector('[data-act=veto]').onclick = () => vetoSheet(a, render);
      slot.replaceChildren(row);
    };
    render(a.mine);
    wrap.append(c);
  }
  app.replaceChildren(wrap);
}
const rawSend = (id, decision, note) => api('/assets/' + id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, decision, note }) });
async function send(id, decision, note) {
  let r;
  try { r = await rawSend(id, decision, note); } catch { alert('No connection. Your answer was not sent: tap again.'); throw new Error('net'); }
  if (r.status === 410) { app.replaceChildren($('<p class="msg" id="blocked">' + esc(r.body.message) + '</p>')); throw new Error('gone'); }
  if (r.status !== 200) { alert('Something went wrong. Tap again.'); throw new Error('bad'); }
}
function vetoSheet(a, render) {
  const s = $('<div class="sheet" role="dialog"><b>What is wrong? (optional)</b><div class="chips" style="margin:10px 0"></div><textarea rows="2" placeholder="Or write a few words" maxlength="200"></textarea><div class="row"><button class="no" id="cancel">Back</button><button class="ok" id="sendno">Send No</button></div></div>');
  const ta = s.querySelector('textarea');
  for (const t of ['Not us', 'Wrong info', 'Too busy', 'Hard to read']) { const b = $('<button>' + t + '</button>'); b.onclick = async () => { await send(a.id, 'veto', t); s.remove(); render({ decision: 'veto' }); }; s.querySelector('.chips').append(b); }
  s.querySelector('#cancel').onclick = () => s.remove();
  s.querySelector('#sendno').onclick = async () => { await send(a.id, 'veto', ta.value.trim()); s.remove(); render({ decision: 'veto' }); };
  document.body.append(s);
}
main();
</script></body></html>`;

export function makeServer() {
  return http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    let m;
    if ((m = u.pathname.match(/^\/r\/([\w-]{20,80})$/))) {
      // Page shell: never leaks campaign data, same page for any token so status is only learnt via the API.
      return send(res, 200, PAGE, "text/html; charset=utf-8");
    }
    if ((m = u.pathname.match(/^\/api\/r\/([\w-]{20,80})(?:\/assets\/(\w+))?$/))) {
      const r = lookup(m[1]);
      if (r.status !== "ok") return send(res, 410, { message: MSG[r.status] });
      const h = sha(m[1]);
      if (req.method === "GET" && !m[2]) {
        const who = (u.searchParams.get("name") || "").trim().slice(0, 40);
        const mine = new Map(
          store.decisions
            .filter((d) => d.h === h && who && d.name === who)
            .map((d) => [d.asset, d]),
        );
        return send(res, 200, {
          campaign: r.link.campaign,
          assets: ASSETS.map((a) => ({
            ...a,
            mine: mine.get(a.id) && { decision: mine.get(a.id).decision },
          })),
        });
      }
      if (req.method === "POST" && m[2] && ASSETS.some((a) => a.id === m[2])) {
        let body = "";
        for await (const c of req) {
          body += c;
          if (body.length > 2000) return send(res, 413, { message: "Too large" });
        }
        let j;
        try {
          j = JSON.parse(body);
        } catch {
          return send(res, 400, { message: "Bad request" });
        }
        if (
          !["approve", "veto"].includes(j.decision) ||
          typeof j.name !== "string" ||
          !j.name.trim()
        )
          return send(res, 400, { message: "Bad request" });
        store.decisions.push({
          h,
          asset: m[2],
          name: j.name.trim().slice(0, 40),
          decision: j.decision,
          note: String(j.note || "").slice(0, 200),
          at: Date.now(),
        });
        return send(res, 200, { ok: true });
      }
    }
    send(res, 404, { message: "Not found" });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 8788);
  const t = createLink();
  makeServer().listen(port, "0.0.0.0", () =>
    console.log(`Open on a phone: http://<machine-ip>:${port}/r/${t}`),
  );
}
