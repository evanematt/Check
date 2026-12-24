// Стоїть перед усім сайтом: без входу не віддається жоден файл, тільки сторінка з кодом.
import { signedIn, json } from './lib/auth.js';
import { LOGIN } from './lib/login.js';

export default async function middleware(req) {
  const { pathname } = new URL(req.url);
  if (pathname === '/api/login' || await signedIn(req)) return; // далі як звичайно
  if (pathname === '/' || pathname === '/index.html') return new Response(LOGIN, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  return json({ error: 'code' }, 401);
}
