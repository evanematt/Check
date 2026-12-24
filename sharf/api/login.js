import { codeOk, newCookie, json } from '../lib/auth.js';

export const GET = () => json({ site: true });

export async function POST(req) {
  let code = ''; try { code = String((await req.json()).code ?? '').slice(0, 100); } catch {}
  if (await codeOk(code)) return json({ ok: true }, 200, { 'set-cookie': await newCookie() });
  await new Promise(r => setTimeout(r, 900)); // щоб коди не перебирали швидко
  return json({ error: 'code' }, 401);
}
