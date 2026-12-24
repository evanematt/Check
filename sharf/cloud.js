// Вікно «Мої дизайни»: зберегти на сайті, відкрити, видалити. Працює лише там, де є сервер (/api).
export async function makeCloud({ pack, thumb, open, say, esc }) {
  const api = async (q = '', o) => { const r = await fetch('/api/designs' + q, o); if (r.status === 401) { location.reload(); throw 0; } if (!r.ok) throw r.status; return r.json(); };
  let all = [], cur = null, busy = false; // cur: збережений дизайн, який зараз відкрито
  try { cur = JSON.parse(localStorage.getItem('sharf-cur')); } catch {}
  const setCur = d => { cur = d; try { d ? localStorage.setItem('sharf-cur', JSON.stringify(d)) : localStorage.removeItem('sharf-cur'); } catch {} };
  const box = document.createElement('dialog'); box.id = 'cloud'; box.setAttribute('aria-labelledby', 'cloud-h');
  box.innerHTML = `<div class="top"><h2 id="cloud-h">Мої дизайни</h2><button data-c="close" aria-label="Закрити"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <form><label for="cloud-n">Назва</label><input type="text" id="cloud-n" maxlength="60" required autocomplete="off"><div class="row" id="cloud-b"></div><p class="note" id="cloud-m" role="status"></p></form><ul id="cloud-l"></ul>
    <p class="note">Ці дизайни бачить кожен, хто має код доступу.</p>`;
  document.body.append(box);
  const q = s => box.querySelector(s), note = t => q('#cloud-m').textContent = t;
  const when = t => new Date(t).toLocaleString('uk', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function draw() {
    q('#cloud-b').innerHTML = cur ? '<button class="pri" name="how" value="same">Зберегти зміни</button><button name="how" value="new">Зберегти як новий</button>' : '<button class="pri" name="how" value="new">Зберегти</button>';
    q('#cloud-l').innerHTML = all.map(d => `<li${d.id === cur?.id ? ' class="on"' : ''}><button data-c="open" data-id="${d.id}"><img src="/api/designs?id=${d.id}&thumb&v=${d.at}" alt="" loading="lazy"><b>${esc(d.name)}</b><small>${d.id === cur?.id ? 'Відкритий зараз' : when(d.at)}</small></button><button data-c="del" data-id="${d.id}" aria-label="Видалити «${esc(d.name)}»"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button></li>`).join('');
  }
  async function work(text, f) { if (busy) return; busy = true; box.setAttribute('aria-busy', 'true'); note(text); try { await f(); } catch (e) { if (e !== 0) note(e === 413 ? 'Завеликий дизайн. Прибери одну з картинок.' : e === 404 ? 'Цього дизайну вже немає. Збережи його як новий.' : 'Не вийшло. Перевір інтернет і спробуй ще раз.'); if (e === 404) { setCur(null); draw(); } } busy = false; box.removeAttribute('aria-busy'); }
  const load = () => work('Завантажую…', async () => { all = await api(); if (cur && !all.some(d => d.id === cur.id)) setCur(null); draw(); note(all.length ? '' : 'Поки нічого не збережено.'); });
  box.querySelector('form').onsubmit = e => {
    e.preventDefault(); const name = q('#cloud-n').value.trim(), same = e.submitter?.value === 'same' && cur; if (!name) return;
    work('Зберігаю…', async () => {
      const body = JSON.stringify({ id: same ? cur.id : undefined, name, data: pack(), thumb: thumb() }); if (body.length > 4e6) throw 413;
      const d = await api('', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      setCur({ id: d.id, name: d.name }); all = [d, ...all.filter(x => x.id !== d.id)]; draw(); note(`«${d.name}» збережено.`);
    });
  };
  box.onclick = e => {
    if (e.target === box) return box.close(); const b = e.target.closest('[data-c]'); if (!b) return; if (b.dataset.c === 'close') return box.close();
    const d = all.find(x => x.id === b.dataset.id); if (!d) return;
    if (b.dataset.c === 'open') work('Відкриваю…', async () => { open(await api('?id=' + d.id)); setCur({ id: d.id, name: d.name }); note(''); box.close(); say(`Відкрито «${d.name}».`); });
    else if (confirm(`Видалити «${d.name}» назавжди?`)) work('Видаляю…', async () => { await api('?id=' + d.id, { method: 'DELETE' }); all = all.filter(x => x.id !== d.id); if (cur?.id === d.id) setCur(null); draw(); note('Видалено.'); });
  };
  return naming => { q('#cloud-n').value = cur?.name || ''; draw(); box.showModal(); q(naming ? '#cloud-n' : '[data-c=close]').focus(); load(); };
}
