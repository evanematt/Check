// Background-video library: bundled clips (assets/clips), the user's own clips (IndexedDB) and stock downloads.
//
// A clip reference is the same shape everywhere:
//   { id, title, url, poster, duration, width, height, tags[], source: 'bundled'|'mine', credit, link, license }

const DB_NAME = 'shader-studio';
const STORE = 'clips';

// IndexedDB can be missing or blocked (private windows); fall back to memory for the session.
const memory = new Map();
let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    }).catch(() => null);
  }
  return dbPromise;
}

async function dbOp(mode, fn) {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result ?? null);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

// --- bundled -------------------------------------------------------------------------
let bundled = null;
export async function loadBundled() {
  if (bundled) return bundled;
  try {
    const base = new URL('assets/clips/', document.baseURI);
    const res = await fetch(new URL('manifest.json', base));
    if (!res.ok) throw new Error(String(res.status));
    const list = await res.json();
    bundled = list.map((c) => ({
      id: `bundled:${c.id}`, title: c.title, url: new URL(c.file, base).href, poster: new URL(c.poster, base).href,
      duration: c.duration, width: c.width, height: c.height, tags: c.tags || [], source: 'bundled',
      credit: c.credit, link: c.source, license: c.license,
    }));
  } catch {
    bundled = [];
  }
  return bundled;
}

// --- user clips ----------------------------------------------------------------------
const urls = new Map(); // id -> object URL

function toRef(rec) {
  if (!urls.has(rec.id)) urls.set(rec.id, URL.createObjectURL(rec.blob));
  return {
    id: rec.id, title: rec.name, url: urls.get(rec.id), poster: rec.poster, duration: rec.duration, width: rec.width, height: rec.height,
    tags: rec.tags || [], source: 'mine', credit: rec.credit, link: rec.link, license: rec.license,
  };
}

export async function listMine() {
  const recs = (await dbOp('readonly', (s) => s.getAll())) || [...memory.values()];
  return recs.sort((a, b) => b.added - a.added).map(toRef);
}

/** Read duration / size and make a poster frame. */
export function probeVideo(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.playsInline = true;
    v.src = url;
    const fail = () => reject(new Error('This browser can’t read that video. Try MP4 (H.264) or WebM.'));
    v.onerror = fail;
    v.onloadedmetadata = () => {
      const dur = v.duration;
      v.currentTime = Number.isFinite(dur) ? Math.min(dur * 0.3, dur - 0.05) : 0;
    };
    v.onseeked = () => {
      const c = document.createElement('canvas');
      const k = 320 / v.videoWidth;
      c.width = 320;
      c.height = Math.max(1, Math.round(v.videoHeight * k));
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      resolve({ duration: v.duration, width: v.videoWidth, height: v.videoHeight, poster: c.toDataURL('image/jpeg', 0.7) });
      v.removeAttribute('src');
      v.load();
    };
  });
}

/** Store a video file/blob in the user's library. meta: { name, tags, source, credit, link, license } */
export async function addMine(blob, meta = {}) {
  const tmp = URL.createObjectURL(blob);
  let info;
  try {
    info = await probeVideo(tmp);
  } finally {
    URL.revokeObjectURL(tmp);
  }
  const rec = {
    id: `mine:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: (meta.name || 'clip').slice(0, 60), blob, added: Date.now(), tags: meta.tags || [],
    credit: meta.credit || '', link: meta.link || '', license: meta.license || '', ...info,
  };
  const saved = await dbOp('readwrite', (s) => s.put(rec));
  if (saved === null && !(await db())) memory.set(rec.id, rec);
  return toRef(rec);
}

export async function removeMine(id) {
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  memory.delete(id);
  await dbOp('readwrite', (s) => s.delete(id));
}

// Plain static servers (python -m http.server) don't support Range requests, so videos loaded by URL can't seek.
// Reading a clip into memory first (a Blob URL) makes it seekable everywhere, and the clips are small.
const localUrls = new Map();
export async function localUrl(ref) {
  if (ref.url.startsWith('blob:')) return ref.url;
  if (!localUrls.has(ref.id)) {
    localUrls.set(ref.id, fetch(ref.url).then(async (res) => {
      if (!res.ok) throw new Error(`Could not load ${ref.title} (${res.status})`);
      return URL.createObjectURL(await res.blob());
    }));
  }
  return localUrls.get(ref.id);
}
