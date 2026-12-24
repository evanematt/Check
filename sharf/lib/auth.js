// Вхід по коду. Код і секрет лежать у змінних середовища Vercel, у репозиторії їх немає.
const COOKIE = 'sharf', DAYS = 90, enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const clean = c => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const ready = () => clean(process.env.SHARF_CODE).length >= 6 && (process.env.SHARF_SECRET || '').length >= 32;
// код входить у ключ підпису: зміниш код — усі старі входи перестануть діяти
async function sign(text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(process.env.SHARF_SECRET + '|' + clean(process.env.SHARF_CODE)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
function same(a, b) { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; }

export async function codeOk(code) { return ready() && same(await sign('code:' + clean(code)), await sign('code:' + clean(process.env.SHARF_CODE))); }
export async function newCookie() {
  const till = String(Date.now() + DAYS * 864e5);
  return `${COOKIE}=${till}.${await sign('in:' + till)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
export async function signedIn(req) {
  if (!ready()) return false;
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)sharf=(\d{13})\.([0-9a-f]{64})(?:;|$)/);
  return !!m && +m[1] > Date.now() && same(m[2], await sign('in:' + m[1]));
}
export const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
