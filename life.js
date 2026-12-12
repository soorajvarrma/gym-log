// Food, activity and weekly summary. Uses helpers from app.js (S, save, DB, $, esc, toast, segCtl, lineChart, go, render...).
'use strict';

const NUTR = [['kcal', 'Calories', 'kcal'], ['p', 'Protein', 'g'], ['c', 'Carbs', 'g'], ['f', 'Fat', 'g'], ['fib', 'Fiber', 'g']];

// Values per 100 g as weighed (raw). "check" = estimated or from a third-party listing: compare with your pack.
const DEFAULT_FOODS = {
  toor_dal: { name: 'Toor dal (raw)', kcal: 335, p: 22.3, c: 57.6, f: 1.7, fib: 9.1, src: 'Indian food composition data; carbs and fiber approximate' },
  ponni_rice: { name: 'Ponni rice (raw)', kcal: 348, p: 7.0, c: 78, f: 0.5, fib: 0.9, src: 'Ponni rice pack labels' },
  modern_bread: { name: 'Modern bread', kcal: 282, p: 7.0, c: 58, f: 2.5, fib: 2.0, check: true, src: 'Third-party listing. Check your pack and edit.' },
  pb_powder: { name: 'TruHealth PB powder (unsweetened)', kcal: 488, p: 55, c: 25, f: 15.6, fib: 8, check: true, src: 'Calories, protein and fat from TruHealth; carbs and fiber estimated' },
  honey: { name: 'Honey', kcal: 304, p: 0.3, c: 82.4, f: 0, fib: 0.2, src: 'Standard food tables' },
  skim_curd: { name: 'Milma skimmed curd', kcal: 42, p: 4.7, c: 4.7, f: 0.1, fib: 0, src: 'Milma pack listing' },
  green_gram: { name: 'Green gram, whole (raw)', kcal: 347, p: 24, c: 56.7, f: 1.2, fib: 16.3, src: 'Indian food composition data' },
  egg: { name: 'Egg', kcal: 143, p: 12, c: 0.7, f: 9.5, fib: 0, piece: { label: 'egg', g: 50 }, src: 'Set to 6 g protein per egg' },
  whey: { name: 'Fuel One Whey Max', kcal: 402, p: 75, c: 12.8, f: 5.7, fib: 0, piece: { label: 'scoop', g: 36 }, src: 'Brand: 27 g protein per scoop' },
  yeast_protein: { name: 'Nutrabay yeast protein', kcal: 372, p: 70, c: 17.3, f: 4.1, fib: 0, piece: { label: 'scoop', g: 36 }, check: true, src: 'Third-party listing (36 g serving). Check your tub.' },
  soya: { name: 'Soya chunks (raw)', kcal: 345, p: 52, c: 33, f: 0.5, fib: 9, src: 'Nutrela pack listing' },
};

// kcal per kg per hour, deliberately conservative (below the Compendium MET values, minus resting burn and breaks)
const ACTS = { badminton: { name: 'Badminton', factor: 3.5 }, cricket: { name: 'Cricket', factor: 2.5 }, other: { name: 'Other', factor: 2.5 } };

const dkey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const r1 = (x) => Math.round(x * 10) / 10;
function weekStartSun(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime() - d.getDay() * DAY; }

function ensureLife() {
  S.foods = S.foods || {};
  for (const [k, v] of Object.entries(DEFAULT_FOODS)) if (!S.foods[k]) S.foods[k] = { ...v };
  S.foodLog = S.foodLog || [];
  S.meals = S.meals || [];
  S.acts = S.acts || [];
  S.targets = Object.assign({ kcal: null, p: 150, c: null, f: null, fib: 30 }, S.targets || {});
  S.profile = Object.assign({ bw: 85 }, S.profile || {});
}
function currentBW() { const s = [...S.sessions].reverse().find(x => x.bw > 0); return s ? +s.bw : S.profile.bw; }
function macros(foodId, g) {
  const f = S.foods[foodId]; const o = {}; if (!f) return { kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
  NUTR.forEach(([k]) => { o[k] = (f[k] || 0) * g / 100; }); return o;
}
function dayTotals(date) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
  S.foodLog.filter(e => e.date === date).forEach(e => NUTR.forEach(([k]) => { t[k] += e.m[k] || 0; }));
  return t;
}
function actKcal(type, minutes) { return Math.round((ACTS[type] || ACTS.other).factor * currentBW() * minutes / 60 / 10) * 10; }
async function markDirty(date) {
  const days = (await DB.get('dayQueue')) || {};
  days[date] = { date, foods: S.foodLog.filter(e => e.date === date).map(e => ({ food: S.foods[e.food]?.name || e.name, grams: e.g, kcal: r1(e.m.kcal), protein: r1(e.m.p), carbs: r1(e.m.c), fat: r1(e.m.f), fiber: r1(e.m.fib) })), activities: S.acts.filter(a => a.date === date).map(a => ({ activity: a.name, minutes: a.min, kcal: a.kcal })) };
  await DB.set('dayQueue', days);
  if (!NATIVE) try { const reg = await navigator.serviceWorker?.ready; if (reg && reg.sync) await reg.sync.register('sync-workouts'); } catch (e) { }
  flushQueue();
}

// ---------- Food tab ----------
const fui = { date: null, q: '' };
function bar(label, val, target, unit, cls) {
  const pct = target ? Math.min(100, val / target * 100) : 0;
  const hit = target && val >= target;
  return `<div class="nbar ${cls || ''}"><div class="nlab"><span>${label}</span><b class="num">${Math.round(val)}${target ? `<small> / ${target} ${unit}</small>` : `<small> ${unit}</small>`}</b></div>${target ? `<div class="mtrack"><div class="mfill ${hit ? 'ok' : ''}" style="width:${pct}%"></div></div>` : ''}</div>`;
}
function viewFood() {
  ensureLife();
  const date = fui.date || dkey(Date.now());
  const today = dkey(Date.now());
  const t = dayTotals(date), T = S.targets;
  const entries = S.foodLog.filter(e => e.date === date).sort((a, b) => a.ts - b.ts);
  const acts = S.acts.filter(a => a.date === date);
  const label = date === today ? 'Today' : date === dkey(Date.now() - DAY) ? 'Yesterday' : new Date(fromKey(date)).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const burned = acts.reduce((a, x) => a + x.kcal, 0);
  const rows = entries.map(e => {
    const f = S.foods[e.food];
    const amt = f && f.piece && e.g % f.piece.g === 0 ? `${e.g / f.piece.g} ${f.piece.label}${e.g / f.piece.g === 1 ? '' : 's'}` : `${e.g} g`;
    return `<button class="fentry" data-a="fedit" data-id="${e.id}"><span><b>${esc(f ? f.name : e.name)}</b><small>${amt}</small></span><span class="num">${Math.round(e.m.kcal)}<small> kcal</small><em>${r1(e.m.p)} g protein</em></span></button>`;
  }).join('');
  return `<header><h1>Food</h1></header>
    <div class="datenav"><button data-a="fday" data-d="-1" aria-label="Previous day">‹</button><b>${label}</b><button data-a="fday" data-d="1" aria-label="Next day" ${date >= today ? 'disabled' : ''}>›</button></div>
    <div class="card ftotals">
      <div class="kcalbig"><b class="num">${Math.round(t.kcal)}</b><span>kcal eaten${T.kcal ? ` of ${T.kcal}` : ''}${burned ? `, about ${burned} burned playing` : ''}</span></div>
      ${bar('Protein', t.p, T.p, 'g', 'prot')}
      ${bar('Fiber', t.fib, T.fib, 'g')}
      <div class="cf"><span>Carbs <b class="num">${Math.round(t.c)}</b>${T.c ? `/${T.c}` : ''} g</span><span>Fat <b class="num">${Math.round(t.f)}</b>${T.f ? `/${T.f}` : ''} g</span></div>
    </div>
    <div class="fbtns"><button class="btn primary" data-a="fadd">+ Add food</button><button class="btn" data-a="fmeals">Saved meals</button></div>
    ${entries.length ? `<div class="card">${rows}</div>` : `<div class="empty">Nothing logged ${date === today ? 'yet today' : 'on this day'}. Tap Add food.</div>`}
    <h3>Activity</h3>
    ${acts.map(a => `<button class="card actrow" data-a="aedit" data-id="${a.id}"><span><b>${esc(a.name)}</b><small>${a.min} min</small></span><span class="num">~${a.kcal}<small> kcal</small></span></button>`).join('')}
    <button class="btn wide" data-a="aadd">+ Log badminton or other play</button>
    <button class="btn wide ghost" data-a="fmyfoods">My foods (${Object.keys(S.foods).length})</button>`;
}

function openSheet(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; document.body.classList.add('modal-open'); delete m.dataset.ex; }
function foodPicker() {
  const recentIds = [...new Set(S.foodLog.slice().sort((a, b) => b.ts - a.ts).map(e => e.food))].filter(id => S.foods[id]).slice(0, 6);
  const q = fui.q.toLowerCase();
  const all = Object.keys(S.foods).filter(id => S.foods[id].name.toLowerCase().includes(q)).sort((a, b) => S.foods[a].name.localeCompare(S.foods[b].name));
  const item = (id) => { const f = S.foods[id]; return `<button class="altbtn" data-a="fpick" data-id="${id}"><b>${esc(f.name)}</b><span class="sub">${f.kcal} kcal, ${f.p} g protein per 100 g${f.piece ? `, 1 ${f.piece.label} = ${f.piece.g} g` : ''}</span></button>`; };
  return `<div class="shead"><h2>Add food</h2><button class="close" data-a="close">✕</button></div>
    <input class="inp full" id="fsearch" placeholder="Search your foods" value="${esc(fui.q)}" autocomplete="off">
    <div id="flist">${!q && recentIds.length ? `<h3>Recent</h3>${recentIds.map(item).join('')}<h3>All foods</h3>` : ''}${all.map(item).join('') || '<div class="sub">No match. Add it under My foods.</div>'}</div>
    <button class="btn wide ghost" data-a="fnew">+ New food</button>`;
}
function amountSheet(id, entry) {
  const f = S.foods[id];
  const g = entry ? entry.g : (f.piece ? f.piece.g : 100);
  const usePieces = f.piece && (!entry || entry.g % f.piece.g === 0);
  return `<div class="shead"><h2>${esc(f.name)}</h2><button class="close" data-a="close">✕</button></div>
    ${f.check ? `<div class="note">These values are estimates: ${esc(f.src)}</div>` : ''}
    <div class="amount">
      ${f.piece ? `<div class="seg"><button class="${usePieces ? 'on' : ''}" data-a="funit" data-u="pc">${f.piece.label}s</button><button class="${usePieces ? '' : 'on'}" data-a="funit" data-u="g">grams</button></div>` : ''}
      <div class="amtrow"><button data-a="fstep" data-d="-1">−</button><input type="number" inputmode="decimal" class="inp num" id="famt" value="${usePieces ? g / f.piece.g : g}" data-unit="${usePieces ? 'pc' : 'g'}" data-food="${id}"><span id="funitlab">${usePieces ? f.piece.label + 's' : 'g'}</span><button data-a="fstep" data-d="1">+</button></div>
      <div id="fprev" class="fprev"></div>
    </div>
    <button class="btn primary wide" data-a="${entry ? 'fsave' : 'flog'}" data-id="${id}" ${entry ? `data-e="${entry.id}"` : ''}>${entry ? 'Save' : 'Add to ' + (fui.date && fui.date !== dkey(Date.now()) ? 'this day' : 'today')}</button>
    ${entry ? `<button class="btn wide scrapbtn" data-a="fdel" data-e="${entry.id}">Delete entry</button>` : '<button class="btn wide ghost" data-a="fadd">Back to list</button>'}`;
}
function amtGrams() { const el = $('#famt'); if (!el) return 0; const f = S.foods[el.dataset.food]; const v = +el.value || 0; return el.dataset.unit === 'pc' ? v * f.piece.g : v; }
function updatePreview() {
  const el = $('#famt'); if (!el) return;
  const g = amtGrams(), m = macros(el.dataset.food, g);
  $('#fprev').innerHTML = `<b class="num">${Math.round(m.kcal)}</b> kcal · ${r1(m.p)} g protein · ${r1(m.c)} g carbs · ${r1(m.f)} g fat · ${r1(m.fib)} g fiber${el.dataset.unit === 'pc' ? ` <span class="sub">(${g} g)</span>` : ''}`;
}
function foodForm(id) {
  const f = id ? S.foods[id] : { name: '', kcal: '', p: '', c: '', f: '', fib: '' };
  return `<div class="shead"><h2>${id ? 'Edit food' : 'New food'}</h2><button class="close" data-a="close">✕</button></div>
    <p class="sub">Enter values per 100 g, exactly as on the label (as weighed raw).</p>
    <label>Name<input class="inp" id="ff_name" value="${esc(f.name)}"></label>
    <div class="grid2">${NUTR.map(([k, l, u]) => `<label>${l} (${u})<input type="number" step="any" inputmode="decimal" class="inp" id="ff_${k}" value="${f[k] ?? ''}"></label>`).join('')}
    <label>Piece name (optional)<input class="inp" id="ff_pl" value="${esc(f.piece?.label || '')}" placeholder="e.g. egg, scoop"></label>
    <label>1 piece = grams<input type="number" step="any" class="inp" id="ff_pg" value="${f.piece?.g || ''}"></label></div>
    ${f.src ? `<div class="sub" style="margin-top:8px">Source: ${esc(f.src)}</div>` : ''}
    <div class="err" id="fferr"></div>
    <button class="btn primary wide" data-a="ffsave" ${id ? `data-id="${id}"` : ''}>Save food</button>
    ${id ? `<button class="btn wide scrapbtn" data-a="ffdel" data-id="${id}">Delete food</button>` : ''}`;
}
function myFoods() {
  return `<div class="shead"><h2>My foods</h2><button class="close" data-a="close">✕</button></div>
    <p class="sub">All values are per 100 g, as weighed raw. Items marked "check" are estimates; compare them with your pack.</p>
    ${Object.keys(S.foods).sort((a, b) => S.foods[a].name.localeCompare(S.foods[b].name)).map(id => { const f = S.foods[id]; return `<button class="altbtn" data-a="ffedit" data-id="${id}"><b>${esc(f.name)} ${f.check ? '<span class="pill chk">check</span>' : ''}</b><span class="sub">${f.kcal} kcal · P ${f.p} · C ${f.c} · F ${f.f} · Fiber ${f.fib}</span></button>`; }).join('')}
    <button class="btn primary wide" data-a="fnew">+ New food</button>`;
}
function mealsSheet() {
  return `<div class="shead"><h2>Saved meals</h2><button class="close" data-a="close">✕</button></div>
    <p class="sub">Add a whole meal in one tap.</p>
    ${S.meals.map(m => { const t = m.items.reduce((a, i) => { const x = macros(i.food, i.g); a.k += x.kcal; a.p += x.p; return a; }, { k: 0, p: 0 }); return `<div class="card meal"><div><b>${esc(m.name)}</b><div class="sub">${m.items.map(i => `${esc(S.foods[i.food]?.name || '?')} ${i.g} g`).join(', ')}</div><div class="sub">${Math.round(t.k)} kcal, ${r1(t.p)} g protein</div></div><div class="mealbtns"><button class="btn primary" data-a="mlog" data-id="${m.id}">Add</button><button class="btn ghost" data-a="mdel" data-id="${m.id}">Delete</button></div></div>`; }).join('') || '<div class="empty">No saved meals yet.</div>'}
    <button class="btn wide" data-a="mfromday">Save this day's food as a meal</button>`;
}
function actSheet(a) {
  const type = a ? a.type : 'badminton', min = a ? a.min : 60;
  return `<div class="shead"><h2>${a ? 'Edit activity' : 'Log activity'}</h2><button class="close" data-a="close">✕</button></div>
    <div class="seg">${Object.entries(ACTS).map(([k, v]) => `<button class="${k === type ? 'on' : ''}" data-a="atype" data-t="${k}">${v.name}</button>`).join('')}</div>
    <label id="aname" ${type === 'other' ? '' : 'hidden'}>What did you play?<input class="inp" id="a_name" value="${a && a.type === 'other' ? esc(a.name) : ''}" placeholder="e.g. football"></label>
    <label>Minutes played<input type="number" inputmode="numeric" class="inp num" id="a_min" value="${min}"></label>
    <div class="chips">${[30, 45, 60, 90, 120].map(x => `<button class="chip" data-a="amin" data-m="${x}">${x} min</button>`).join('')}</div>
    <div class="fprev" id="aprev" data-type="${type}"></div>
    <p class="sub">The estimate is deliberately on the low side, based on your bodyweight (${currentBW()} kg). Use it as a rough guide for eating a bit more on play days.</p>
    <button class="btn primary wide" data-a="asave" ${a ? `data-id="${a.id}"` : ''}>Save</button>
    ${a ? `<button class="btn wide scrapbtn" data-a="adel" data-id="${a.id}">Delete</button>` : ''}`;
}
function updateActPrev() { const p = $('#aprev'); if (!p) return; const min = +$('#a_min').value || 0; p.innerHTML = `About <b class="num">${actKcal(p.dataset.type, min)}</b> kcal burned`; }

// ---------- Weekly summary ----------
const wui = { off: 0 };
function weekData(ws) {
  const we = ws + 7 * DAY;
  const sess = S.sessions.filter(s => s.start >= ws && s.start < we);
  const days = []; for (let i = 0; i < 7; i++) days.push(dkey(ws + i * DAY + 3600000));
  const logged = days.filter(d => S.foodLog.some(e => e.date === d));
  const tot = { kcal: 0, p: 0, c: 0, f: 0, fib: 0 };
  logged.forEach(d => { const t = dayTotals(d); NUTR.forEach(([k]) => { tot[k] += t[k]; }); });
  const avg = {}; NUTR.forEach(([k]) => { avg[k] = logged.length ? tot[k] / logged.length : 0; });
  const protHit = logged.filter(d => dayTotals(d).p >= S.targets.p).length;
  const acts = S.acts.filter(a => days.includes(a.date));
  const mus = {}; sess.forEach(s => { for (const [k, v] of Object.entries(sessionStats(s).muscles)) mus[k] = (mus[k] || 0) + v; });
  const prs = sess.flatMap(s => s.prs || []);
  const sets = sess.reduce((a, s) => a + sessionStats(s).sets, 0);
  const meas = (key) => { const xs = S.sessions.filter(s => s[key] > 0); const inW = xs.filter(s => s.start >= ws && s.start < we); const before = xs.filter(s => s.start < ws).pop(); return { now: inW.length ? +inW[inW.length - 1][key] : null, before: before ? +before[key] : null }; };
  return { ws, days, sess, logged, avg, protHit, acts, mus, prs, sets, waist: meas('waist'), bw: meas('bw') };
}
function fmtReview(txt) {
  return esc(txt).split(/\n+/).map(l => /^\s*[-•]\s+/.test(l) ? `<li>${l.replace(/^\s*[-•]\s+/, '')}</li>` : /^#+\s/.test(l) ? `<h3>${l.replace(/^#+\s/, '')}</h3>` : `<p>${l}</p>`).join('').replace(/(<li>.*?<\/li>)+/g, m => `<ul>${m}</ul>`).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}
let reviewsCache = [];
function viewWeek() {
  ensureLife();
  const ws = weekStartSun(Date.now()) - wui.off * 7 * DAY;
  const w = weekData(ws);
  const end = ws + 6 * DAY;
  const range = `${fmtDate(ws, { weekday: 'short', day: 'numeric', month: 'short' })} to ${fmtDate(end, { weekday: 'short', day: 'numeric', month: 'short' })}`;
  const rv = reviewsCache.find(r => r.week === dkey(ws));
  const T = S.targets;
  const delta = (o, u) => o.now == null ? '<span class="sub">not logged</span>' : `<b class="num">${o.now}</b> ${u}${o.before != null ? ` <span class="${o.now <= o.before ? 'good' : 'bad'}">(${o.now - o.before > 0 ? '+' : ''}${r1(o.now - o.before)})</span>` : ''}`;
  const actMin = w.acts.reduce((a, x) => a + x.min, 0), actK = w.acts.reduce((a, x) => a + x.kcal, 0);
  return `<div class="datenav"><button data-a="wk" data-d="1" aria-label="Previous week">‹</button><b>${wui.off === 0 ? 'This week' : wui.off === 1 ? 'Last week' : range}</b><button data-a="wk" data-d="-1" aria-label="Next week" ${wui.off === 0 ? 'disabled' : ''}>›</button></div>
    <div class="sub" style="text-align:center;margin:-4px 0 12px">${range}${wui.off === 0 ? '. Closes Saturday 11 pm.' : ''}</div>
    ${rv ? `<div class="card review"><h3>Claude's review</h3>${fmtReview(rv.text)}</div>` : wui.off === 0 ? '' : '<div class="card sub">No written review for this week.</div>'}
    <div class="stats"><div><b>${w.sess.length}</b><span>workout${w.sess.length === 1 ? '' : 's'}</span></div><div><b>${w.prs.length}</b><span>PRs</span></div><div><b>${actMin ? r1(actMin / 60) : 0}</b><span>hours played</span></div></div>
    <div class="card"><h3>Nutrition, daily average</h3>
      ${w.logged.length ? `<div class="sub" style="margin-bottom:8px">From ${w.logged.length} of 7 days logged. Protein target hit on ${w.protHit} of them.</div>
      ${bar('Calories', w.avg.kcal, T.kcal, 'kcal')}${bar('Protein', w.avg.p, T.p, 'g', 'prot')}${bar('Fiber', w.avg.fib, T.fib, 'g')}${bar('Carbs', w.avg.c, T.c, 'g')}${bar('Fat', w.avg.f, T.f, 'g')}
      <div class="daydots">${w.days.map(d => { const t = S.foodLog.some(e => e.date === d) ? dayTotals(d) : null; return `<div class="dd ${t ? (t.p >= T.p ? 'hit' : 'miss') : ''}"><span>${'SMTWTFS'[new Date(fromKey(d)).getDay()]}</span><b>${t ? Math.round(t.p) : '–'}</b></div>`; }).join('')}</div><div class="sub">Protein per day (g). Green = target hit.</div>` : '<div class="sub">No food logged this week.</div>'}
    </div>
    <div class="card"><h3>Training</h3>
      ${w.sess.length ? w.sess.map(s => { const sc = sessionScore(s); return `<button class="sline link" data-a="sum" data-id="${s.id}"><span>${fmtDate(s.start, { weekday: 'short' })} · ${DAYS[s.day]}</span><span>score ${sc.score} ›</span></button>`; }).join('') + `<div class="sub" style="margin-top:8px">${w.sets} sets in total.</div>${muscleBars(w.mus, 24, [10, 20])}` : '<div class="sub">No workouts this week.</div>'}
    </div>
    <div class="card"><h3>Play</h3>${w.acts.length ? w.acts.map(a => `<div class="sline"><span>${fmtDate(fromKey(a.date), { weekday: 'short' })} · ${esc(a.name)}</span><span>${a.min} min, ~${a.kcal} kcal</span></div>`).join('') + `<div class="sub" style="margin-top:8px">${actMin} min in total, roughly ${actK} kcal.</div>` : '<div class="sub">No activities logged.</div>'}</div>
    <div class="card"><h3>Body</h3><div class="sline"><span>Waist</span><span>${delta(w.waist, 'cm')}</span></div><div class="sline"><span>Bodyweight</span><span>${delta(w.bw, 'kg')}</span></div></div>`;
}

// ---------- Reviews from the Sheet ----------
async function loadReviews() { reviewsCache = (await DB.get('reviews')) || []; }
async function fetchReviews() {
  const url = S.settings.sheetUrl; if (!url || !navigator.onLine) return;
  try {
    const res = await fetch(url + (url.includes('?') ? '&' : '?') + 'action=reviews');
    const j = await res.json(); if (!j.ok || !Array.isArray(j.reviews)) return;
    const old = (await DB.get('reviews')) || [];
    const merged = j.reviews.map(r => ({ ...r, seen: old.find(o => o.week === r.week && o.created === r.created)?.seen || false }));
    await DB.set('reviews', merged); reviewsCache = merged;
    if (current === 'home' || current === 'progress') render();
  } catch (e) { }
}
function unseenReview() { return reviewsCache.find(r => !r.seen); }
async function markReviewSeen(week) { reviewsCache.forEach(r => { if (r.week === week) r.seen = true; }); await DB.set('reviews', reviewsCache); }

// ---------- Events ----------
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a; const date = fui.date || dkey(Date.now());
  switch (a) {
    case 'fday': { const d = fromKey(date) + (+b.dataset.d) * DAY; fui.date = d > Date.now() ? null : dkey(d); render(); break; }
    case 'fadd': fui.q = ''; openSheet(foodPicker()); setTimeout(() => $('#fsearch')?.focus(), 50); break;
    case 'fpick': openSheet(amountSheet(b.dataset.id)); updatePreview(); break;
    case 'funit': { const el = $('#famt'), f = S.foods[el.dataset.food], g = amtGrams(); el.dataset.unit = b.dataset.u; el.value = b.dataset.u === 'pc' ? r1(g / f.piece.g) : Math.round(g); $('#funitlab').textContent = b.dataset.u === 'pc' ? f.piece.label + 's' : 'g'; b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); updatePreview(); break; }
    case 'fstep': { const el = $('#famt'); const step = el.dataset.unit === 'pc' ? 1 : 10; el.value = Math.max(0, (+el.value || 0) + step * +b.dataset.d); updatePreview(); break; }
    case 'flog': case 'fsave': {
      const g = amtGrams(); if (!(g > 0)) { toast('Enter an amount'); return; }
      if (a === 'flog') S.foodLog.push({ id: uid(), ts: Date.now(), date, food: b.dataset.id, g, m: macros(b.dataset.id, g) });
      else { const e = S.foodLog.find(x => x.id === b.dataset.e); e.g = g; e.m = macros(e.food, g); }
      await save(); closeModal(); render(); toast(a === 'flog' ? `Added ${S.foods[b.dataset.id].name}` : 'Saved'); markDirty(date); break;
    }
    case 'fedit': { const e = S.foodLog.find(x => x.id === b.dataset.id); if (!S.foods[e.food]) { toast('That food was deleted'); return; } openSheet(amountSheet(e.food, e)); updatePreview(); break; }
    case 'fdel': { const e = S.foodLog.find(x => x.id === b.dataset.e); S.foodLog = S.foodLog.filter(x => x.id !== b.dataset.e); await save(); closeModal(); render(); toast('Entry deleted'); markDirty(e.date); break; }
    case 'fmyfoods': openSheet(myFoods()); break;
    case 'fnew': openSheet(foodForm(null)); break;
    case 'ffedit': openSheet(foodForm(b.dataset.id)); break;
    case 'ffsave': {
      const name = $('#ff_name').value.trim(); const vals = {}; let bad = false;
      NUTR.forEach(([k]) => { const v = $('#ff_' + k).value; vals[k] = v === '' ? 0 : +v; if (v === '' && k !== 'fib') bad = true; if (vals[k] < 0) bad = true; });
      if (!name || bad) { $('#fferr').textContent = 'Enter a name and the calories, protein, carbs and fat per 100 g.'; return; }
      const pl = $('#ff_pl').value.trim(), pg = +$('#ff_pg').value;
      const id = b.dataset.id || 'c_' + uid();
      const prev = S.foods[id] || {};
      S.foods[id] = { ...prev, name, ...vals, piece: pl && pg > 0 ? { label: pl, g: pg } : undefined, check: false, src: b.dataset.id ? 'Edited by you' : 'Added by you' };
      await save(); openSheet(myFoods()); toast('Food saved'); break;
    }
    case 'ffdel': { if (!confirm('Delete this food from your list? Entries you already logged keep their numbers.')) return; S.foodLog.forEach(e => { if (e.food === b.dataset.id) e.name = S.foods[b.dataset.id].name; }); delete S.foods[b.dataset.id]; await save(); openSheet(myFoods()); break; }
    case 'fmeals': openSheet(mealsSheet()); break;
    case 'mlog': { const m = S.meals.find(x => x.id === b.dataset.id); m.items.forEach(i => { if (S.foods[i.food]) S.foodLog.push({ id: uid(), ts: Date.now(), date, food: i.food, g: i.g, m: macros(i.food, i.g) }); }); await save(); closeModal(); render(); toast(`Added ${m.name}`); markDirty(date); break; }
    case 'mdel': S.meals = S.meals.filter(x => x.id !== b.dataset.id); await save(); openSheet(mealsSheet()); break;
    case 'mfromday': { const es = S.foodLog.filter(e => e.date === date && S.foods[e.food]); if (!es.length) { toast('Log some food on this day first'); return; } const name = prompt('Name this meal', 'My usual breakfast'); if (!name) return; S.meals.push({ id: uid(), name, items: es.map(e => ({ food: e.food, g: e.g })) }); await save(); openSheet(mealsSheet()); toast('Meal saved'); break; }
    case 'aadd': openSheet(actSheet(null)); updateActPrev(); break;
    case 'aedit': openSheet(actSheet(S.acts.find(x => x.id === b.dataset.id))); updateActPrev(); break;
    case 'atype': { $('#aprev').dataset.type = b.dataset.t; $('#aname').hidden = b.dataset.t !== 'other'; b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); updateActPrev(); break; }
    case 'amin': $('#a_min').value = b.dataset.m; updateActPrev(); break;
    case 'asave': {
      const min = +$('#a_min').value; if (!(min > 0)) { toast('Enter the minutes played'); return; }
      const type = $('#aprev').dataset.type; const name = type === 'other' ? ($('#a_name').value.trim() || 'Other') : ACTS[type].name;
      if (b.dataset.id) Object.assign(S.acts.find(x => x.id === b.dataset.id), { type, name, min, kcal: actKcal(type, min) });
      else S.acts.push({ id: uid(), ts: Date.now(), date, type, name, min, kcal: actKcal(type, min) });
      await save(); closeModal(); render(); toast('Activity saved'); markDirty(date); break;
    }
    case 'adel': { const x = S.acts.find(y => y.id === b.dataset.id); S.acts = S.acts.filter(y => y.id !== b.dataset.id); await save(); closeModal(); render(); markDirty(x.date); break; }
    case 'wk': wui.off = Math.max(0, wui.off + +b.dataset.d); render(); break;
    case 'openreview': { const r = unseenReview(); if (r) { await markReviewSeen(r.week); wui.off = Math.round((weekStartSun(Date.now()) - fromKey(r.week)) / (7 * DAY)); } ui.prog = 'week'; go('progress'); break; }
    case 'notifs': {
      try {
        const p = await Notification.requestPermission();
        if (p !== 'granted') { toast('Notifications are blocked. You will still see the review when you open the app.'); return; }
        const reg = await navigator.serviceWorker.ready;
        if (reg.periodicSync) { await reg.periodicSync.register('weekly-review', { minInterval: 6 * 3600 * 1000 }); toast('Notifications on. Android decides exactly when the app checks.'); }
        else toast('Notifications allowed, but this browser cannot check in the background. You will see the review when you open the app.');
      } catch (e) { toast('Could not turn on notifications: ' + e.message); }
      break;
    }
    case 'savetargets': {
      ['kcal', 'p', 'c', 'f', 'fib'].forEach(k => { const v = $('#t_' + k).value; S.targets[k] = v === '' ? null : +v; });
      const bw = +$('#t_bw').value; if (bw > 0) S.profile.bw = bw;
      await save(); toast('Targets saved'); break;
    }
  }
});
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.id === 'fsearch') { fui.q = t.value; const box = document.createElement('div'); box.innerHTML = foodPicker(); $('#flist').innerHTML = box.querySelector('#flist').innerHTML; }
  else if (t.id === 'famt') updatePreview();
  else if (t.id === 'a_min') updateActPrev();
});

function targetsCard() {
  const T = S.targets;
  return `<div class="card"><h3>Daily targets</h3><div class="sub">Leave a box empty for no target. Protein is set to about 1.8 g per kg of bodyweight.</div>
    <div class="grid2">${NUTR.map(([k, l, u]) => `<label>${l} (${u})<input type="number" inputmode="numeric" class="inp" id="t_${k}" value="${T[k] ?? ''}" placeholder="none"></label>`).join('')}
    <label>Bodyweight (kg)<input type="number" step="any" class="inp" id="t_bw" value="${S.profile.bw}"></label></div>
    <div class="sub">Bodyweight is used for activity estimates when you haven't logged a newer one at a workout.</div>
    <button class="btn primary" data-a="savetargets">Save targets</button></div>
    <div class="card"><h3>Weekly review notifications</h3><div class="sub">Each Saturday at 11 pm Claude writes a review of your week. Turn this on to get a notification when it arrives. Android only allows this for the installed app and decides the exact timing.</div>
    ${NATIVE ? '<div class="sub" style="margin-top:8px">In the Android app the review shows on the Workout tab the next time you open it.</div>' : '<button class="btn" data-a="notifs">Turn on notifications</button>'}</div>`;
}
