// Дизайни у приватному сховищі Vercel Blob. Назва зашита в шлях, тому список читається одним запитом.
import { put, list, get, del } from '@vercel/blob';
import { signedIn, json } from '../lib/auth.js';

const ID = /^[a-z0-9]{12}$/, MAX = 4e6, deny = () => json({ error: 'code' }, 401);
const pathOf = (id, name) => `designs/${id}/${Buffer.from(name).toString('base64url')}.json`, thumbOf = id => `thumbs/${id}.webp`;
const filesOf = async id => (await list({ prefix: `designs/${id}/` })).blobs;
const newest = a => a.sort((x, y) => new Date(y.uploadedAt) - new Date(x.uploadedAt));

export async function GET(req) {
  if (!await signedIn(req)) return deny();
  const q = new URL(req.url).searchParams, id = q.get('id');
  if (!id) {
    const seen = new Set(), out = []; let cursor;
    do { const r = await list({ prefix: 'designs/', cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : null; } while (cursor);
    return json(newest(out).flatMap(b => { const m = b.pathname.match(/^designs\/([a-z0-9]{12})\/([\w-]+)\.json$/); if (!m || seen.has(m[1])) return []; seen.add(m[1]); return [{ id: m[1], name: Buffer.from(m[2], 'base64url').toString(), at: new Date(b.uploadedAt).getTime() }]; }));
  }
  if (!ID.test(id)) return json({ error: 'id' }, 400);
  if (q.has('thumb')) {
    const r = await get(thumbOf(id), { access: 'private' }); if (!r?.stream) return json({ error: 'none' }, 404);
    return new Response(r.stream, { headers: { 'content-type': 'image/webp', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=31536000, immutable' } }); // адреса містить час збереження
  }
  const f = newest(await filesOf(id))[0], r = f && await get(f.pathname, { access: 'private', useCache: false });
  return r?.stream ? new Response(r.stream, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }) : json({ error: 'none' }, 404);
}

export async function POST(req) {
  if (!await signedIn(req)) return deny();
  const text = await req.text(); if (text.length > MAX) return json({ error: 'big' }, 413);
  let o; try { o = JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
  const name = String(o?.name ?? '').trim().slice(0, 60), t = /^data:image\/(?:webp|png);base64,([\w+/=]+)$/.exec(o?.thumb || '');
  if (!name || !o.data?.s || (o.id && !ID.test(o.id))) return json({ error: 'data' }, 400);
  const old = o.id ? await filesOf(o.id) : []; if (o.id && !old.length) return json({ error: 'none' }, 404);
  const id = o.id || Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join(''), path = pathOf(id, name), opt = { access: 'private', addRandomSuffix: false, allowOverwrite: true };
  if (t) await put(thumbOf(id), Buffer.from(t[1], 'base64'), { ...opt, contentType: 'image/webp' });
  await put(path, JSON.stringify(o.data), { ...opt, contentType: 'application/json' });
  const rest = old.filter(b => b.pathname !== path).map(b => b.pathname); if (rest.length) await del(rest); // стару назву прибираємо лише після запису нової
  return json({ id, name, at: Date.now() });
}

export async function DELETE(req) {
  if (!await signedIn(req)) return deny();
  const id = new URL(req.url).searchParams.get('id') || ''; if (!ID.test(id)) return json({ error: 'id' }, 400);
  await del([...(await filesOf(id)).map(b => b.pathname), thumbOf(id)]);
  return json({ ok: true });
}
