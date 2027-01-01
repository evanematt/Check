"""Робить із гладкого рендеру малюнок крейдою: хвилястий край, тон сходинками зі штрихами, зерно паперу.
   draw.py <тека з png> <куди класти webp>   або   draw.py doodles|boom <вхід.png> <вихід.webp>"""
import sys, numpy as np
from PIL import Image
R = np.random.default_rng(7)
def blur(a, k):  # періодичне розмиття, тому плитки сходяться без шва
    for ax in (0, 1):
        s = np.zeros_like(a)
        for i in range(-k, k + 1): s += np.roll(a, i, ax) * (k + 1 - abs(i))
        a = s / (k + 1) ** 2
    return a
norm = lambda a: (a - a.mean()) / a.std()
def cloud(h, w, k): return norm(blur(blur(R.standard_normal((h, w)).astype(np.float32), k), k))
def strokes(h, w, n=26, dy=1, dx=-1, k=1):  # штрихи навскіс
    a, s = blur(R.standard_normal((h, w)).astype(np.float32), k), 0
    for i in range(n): s = s + np.roll(a, (i * dy, i * dx), (0, 1))
    return norm(s)
def sample(im, dy, dx):
    h, w = im.shape[:2]; y, x = np.mgrid[0:h, 0:w].astype(np.float32); y = np.clip(y + dy, 0, h - 1.01); x = np.clip(x + dx, 0, w - 1.01)
    y0, x0 = y.astype(int), x.astype(int); fy, fx = (y - y0)[..., None], (x - x0)[..., None]
    return (im[y0, x0] * (1 - fx) + im[y0, x0 + 1] * fx) * (1 - fy) + (im[y0 + 1, x0] * (1 - fx) + im[y0 + 1, x0 + 1] * fx) * fy
def draw(im, u, wob=2.2, steps=6, tone=.75, fleck=.5, rough=.5, mid=.11):  # u: скільки пікселів у «одиниці» малюнка
    im = im.astype(np.float32) / 255; h, w = im.shape[:2]; im[..., :3] *= im[..., 3:]
    q = lambda k: max(1, int(k * u))
    dy = cloud(h, w, q(7)) * wob * u * .55 + cloud(h, w, q(1.4)) * wob * u * mid; dx = cloud(h, w, q(7)) * wob * u * .55 + cloud(h, w, q(1.4)) * wob * u * mid
    im = sample(im, dy, dx); a = im[..., 3]; c = im[..., :3] / np.maximum(a, 1e-3)[..., None]
    S = strokes(h, w, q(7), 1, -1, q(.25)); G = norm(blur(R.standard_normal((h, w)).astype(np.float32), q(.22)))
    L = (c * [.3, .59, .11]).sum(-1); T = np.round(L * steps + (S * .55 + G * .25) * tone) / steps
    k = np.clip((T + .06) / (L + .06), .62, 1.5)[..., None]; c = c * np.where(k > 1, 1, k) + np.where(k > 1, (1 - c) * np.minimum(.5, (k - 1) * .6), 0)
    hole = (S * .8 + G * .8 > 1.75)[..., None]; c = c * np.where(hole, 1 - fleck * .5, 1)  # просвіти, де крейда не лягла
    a = np.clip((a - .5) * 3 + .5 + (G * .35 + S * .2) * rough * (a < .995), 0, 1) * (a > .02)
    return np.dstack([np.clip(c, 0, 1), a]) * 255
def down(im, f=2):
    h, w = im.shape[:2]; p = im.copy(); p[..., :3] *= p[..., 3:] / 255; p = p[:h // f * f, :w // f * f].reshape(h // f, f, w // f, f, 4).mean((1, 3)); p[..., :3] /= np.maximum(p[..., 3:] / 255, 1e-3); return p
load = lambda p: np.array(Image.open(p).convert('RGBA')); save = lambda a, p, q: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').save(p, 'WEBP', quality=q, method=6)
if sys.argv[1] in ('doodles', 'boom'):
    im = load(sys.argv[2]).astype(np.float32); C = im.shape[1] // 8
    for i in range(18, 32) if sys.argv[1] == 'doodles' else range(15):
        y, x = i // 8 * C, i % 8 * C; im[y:y + C, x:x + C] = draw(im[y:y + C, x:x + C], C / 108, wob=1.7, fleck=.45, tone=.6)
    save(down(im), sys.argv[3], 82); sys.exit()
src, out = sys.argv[1], sys.argv[2]
def cells(name, cols, u, q, **k):
    im = load(f'{src}/{name}.png').astype(np.float32); W = im.shape[1] // cols; H = W if name != 'cards' else im.shape[0]
    for y in range(0, im.shape[0], H):
        for x in range(0, im.shape[1], W):
            if im[y:y + H, x:x + W, 3].max() > 0: im[y:y + H, x:x + W] = draw(im[y:y + H, x:x + W], u, **k)
    save(down(im), f'{out}/{name}.webp', q)
cells('drawn', 8, 448 / 106, 82)
cells('cards', 5, 2, 80, wob=1.6, tone=.32, steps=9, fleck=.12)
im = load(f'{src}/marks.png').astype(np.float32); W = 256
for i in range(17):
    s = draw(im[:, i * W:(i + 1) * W], W / 104, wob=1.6, rough=.8); g = norm(strokes(W, W, 16, 1, -1, 1)); s[..., :3] = 255; s[..., 3] *= np.clip(1.16 - .16 * (g > 1.25) * 3, 0, 1); im[:, i * W:(i + 1) * W] = s
m = down(im); rows = []  # рядки: чорний, червоний, світлий, яскраво-червоний (два останні для чорних карт)
for col in ((26, 23, 18), (224, 47, 31), (246, 241, 228), (255, 90, 60)): r = m.copy(); r[..., :3] = col; rows.append(r)
save(np.vstack(rows), f'{out}/marks.webp', 88)
f = draw(load(f'{src}/felt.png'), 3.2, wob=1.5, steps=11, tone=.7, fleck=.3); f[..., 3] *= np.clip((1 - np.linspace(0, 1, f.shape[0])) / .2, 0, 1)[:, None]; save(f, f'{out}/felt.webp', 55)
g = strokes(256, 256, 18, 1, -1, 1) * .7 + norm(blur(R.standard_normal((256, 256)).astype(np.float32), 1)) * .6  # плитка зерна поверх рівних площин
t = np.zeros((256, 256, 4)); t[..., :3] = np.where(g[..., None] > 0, 255, 0); t[..., 3] = np.clip(np.abs(g) - .9, 0, 1) * 24; save(t, f'{out}/grain.webp', 70)
