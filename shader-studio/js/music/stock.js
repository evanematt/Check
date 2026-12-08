// Stock-video search (Pexels, Pixabay) with the user's own free API key.
// Each adapter returns normalised results; downloading goes through downloadStock().
//
//   result = { id, title, thumb, duration, fileUrl, width, height, credit, link, provider, license }
//
// Requests go straight from the browser. If a provider blocks CORS for your origin, run them through your own
// proxy and set its address as the Base URL.

const trim = (s) => s.replace(/\/+$/, '');

async function json(res) {
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json()).error?.message || (await res.text()); } catch { /* ignore */ }
    throw new Error(`${res.status} ${String(msg).slice(0, 160) || res.statusText}`.trim());
  }
  return res.json();
}

export const STOCK_PROVIDERS = [
  {
    id: 'pexels',
    name: 'Pexels',
    defaultBase: 'https://api.pexels.com',
    keyHint: 'Free key at pexels.com/api',
    license: 'Pexels License (free to use, attribution appreciated)',
    async search({ key, base, query, orientation, signal }) {
      const q = new URLSearchParams({ query: query || 'abstract', per_page: '24' });
      if (orientation && orientation !== 'any') q.set('orientation', orientation);
      const data = await json(await fetch(`${trim(base)}/videos/search?${q}`, { headers: { authorization: key }, signal }));
      return (data.videos || []).map((v) => {
        const files = (v.video_files || []).filter((f) => f.file_type === 'video/mp4' && f.link);
        // the file closest to 720 px on its short side: sharp enough, small enough
        const pick = files.sort((a, b) => Math.abs(Math.min(a.width, a.height) - 720) - Math.abs(Math.min(b.width, b.height) - 720))[0];
        return pick && {
          id: `pexels:${v.id}`, title: (v.url || '').split('/').filter(Boolean).pop()?.replace(/-\d+$/, '').replace(/-/g, ' ') || `Pexels ${v.id}`,
          thumb: v.image, duration: v.duration, fileUrl: pick.link, width: pick.width, height: pick.height,
          credit: `${v.user?.name || 'Pexels'} / Pexels`, link: v.url, provider: 'pexels', license: this.license,
        };
      }).filter(Boolean);
    },
  },
  {
    id: 'pixabay',
    name: 'Pixabay',
    defaultBase: 'https://pixabay.com',
    keyHint: 'Free key at pixabay.com/api/docs',
    license: 'Pixabay Content License (free to use)',
    async search({ key, base, query, orientation, signal }) {
      const q = new URLSearchParams({ key, q: query || 'abstract', per_page: '24', safesearch: 'true' });
      const data = await json(await fetch(`${trim(base)}/api/videos/?${q}`, { signal }));
      return (data.hits || []).map((h) => {
        const v = h.videos?.medium?.url ? h.videos.medium : h.videos?.large?.url ? h.videos.large : h.videos?.small;
        if (!v?.url) return null;
        return {
          id: `pixabay:${h.id}`, title: (h.tags || `Pixabay ${h.id}`).split(',')[0].trim(), thumb: v.thumbnail || h.videos?.small?.thumbnail,
          duration: h.duration, fileUrl: v.url, width: v.width, height: v.height,
          credit: `${h.user || 'Pixabay'} / Pixabay`, link: h.pageURL, provider: 'pixabay', license: this.license,
        };
      }).filter(Boolean).sort((a, b) => {
        // Pixabay has no orientation filter: just list the preferred orientation first
        const want = (r) => (orientation === 'portrait' ? r.height > r.width : orientation === 'landscape' ? r.width > r.height : true);
        return Number(want(b)) - Number(want(a));
      });
    },
  },
];

export const getStockProvider = (id) => STOCK_PROVIDERS.find((p) => p.id === id) || STOCK_PROVIDERS[0];

/** Download a result's video file into a Blob. */
export async function downloadStock(result, signal) {
  const res = await fetch(result.fileUrl, { signal });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  return res.blob();
}
