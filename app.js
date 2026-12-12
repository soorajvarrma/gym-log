// Gym Log app. Vanilla JS, data in IndexedDB, works offline.
'use strict';

// ---------- Storage ----------
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const rq = indexedDB.open('gymlog', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => { this.db = rq.result; res(); };
      rq.onerror = () => rej(rq.error);
    });
  },
  op(mode, fn) {
    return new Promise((res, rej) => {
      const st = this.db.transaction('kv', mode).objectStore('kv');
      const rq = fn(st);
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
  },
  get(k) { return this.op('readonly', s => s.get(k)); },
  set(k, v) { return this.op('readwrite', s => s.put(v, k)); },
  del(k) { return this.op('readwrite', s => s.delete(k)); },
  keys() { return this.op('readonly', s => s.getAllKeys()); },
};

let S = null; // app state
const DAY = 86400000;
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const round = (w) => Math.round(w * 4) / 4;
const fmtW = (w) => (w == null || w === '' ? '–' : (+w).toString());
const e1rm = (w, r) => (w > 0 && r > 0 ? w * (1 + r / 30) : 0);

function freshState() {
  return { v: 1, plan: JSON.parse(JSON.stringify(DEFAULT_PLAN)), exCfg: {}, sessions: [], current: null, settings: { sheetUrl: '', lastExport: null, lastSync: null } };
}
async function save() { await DB.set('state', S); }

function cfg(exId) {
  const e = EX[exId], c = CATS[e.cat], o = S.exCfg[exId] || {};
  return { repMin: o.repMin ?? c.repMin, repMax: o.repMax ?? c.repMax, inc: o.inc ?? e.inc, rest: o.rest ?? c.rest, notes: o.notes || '' };
}
function setCfg(exId, patch) { S.exCfg[exId] = Object.assign({}, S.exCfg[exId] || {}, patch); save(); }

// ---------- History & progression ----------
function exHistory(exId) {
  const out = [];
  for (const s of S.sessions) {
    for (const it of s.items) {
      if (it.ex !== exId) continue;
      const sets = it.log.filter(l => l.done && l.w > 0 && l.r > 0);
      if (sets.length) out.push({ date: s.start, deload: s.deload, sets, sid: s.id });
    }
  }
  return out.sort((a, b) => a.date - b.date);
}

function nextTarget(exId, n) {
  const c = cfg(exId);
  const h = exHistory(exId).filter(x => !x.deload);
  if (!h.length) return { w: null, reps: Array(n).fill(c.repMin), note: `First time: pick a weight you can do for about ${c.repMin}–${c.repMin + 2} good reps.` };
  const last = h[h.length - 1];
  const done = last.sets;
  const W = done[0].w;
  let R = done.map(x => x.r);
  while (R.length < n) R.push(R[R.length - 1]);
  R = R.slice(0, n);
  if (R.every(x => x >= c.repMax)) return { w: round(W + c.inc), reps: Array(n).fill(c.repMin), note: `You hit ${c.repMax} reps on every set. Weight goes up!`, up: true };
  const missedSess = (sets) => sets[0].tw != null && sets[0].w === sets[0].tw && sets.some(x => x.tr != null && x.r < x.tr);
  if (missedSess(done)) {
    let miss = 0;
    for (let i = h.length - 1; i >= 0; i--) { if (h[i].sets[0].w === W && missedSess(h[i].sets)) miss++; else break; }
    const reps = done.map(x => x.tr ?? c.repMin);
    while (reps.length < n) reps.push(reps[reps.length - 1]);
    const note = miss >= 2 ? `Missed this target ${miss} sessions in a row. Consider dropping to ${Math.round(W * 0.9 / c.inc) * c.inc} kg and building back up.` : 'Missed the target last time, so it stays the same.';
    return { w: W, reps: reps.slice(0, n).map(x => Math.min(x, c.repMax)), note, miss };
  }
  R = R.map(x => Math.min(x, c.repMax));
  const m = Math.max(...R);
  const next = R.slice();
  if (R.every(x => x === m)) next[0] = m + 1; else next[R.findIndex(x => x < m)] += 1;
  return { w: W, reps: next };
}

function sessionStats(s) {
  const muscles = {}; let sets = 0, volume = 0;
  for (const it of s.items) {
    for (const l of it.log) {
      if (!l.done) continue;
      sets++; volume += (l.w || 0) * (l.r || 0);
      for (const [m, f] of Object.entries(EX[it.ex].m)) muscles[m] = (muscles[m] || 0) + f;
    }
  }
  return { muscles, sets, volume };
}

// ---------- Session ----------
function buildItem(p, deload) {
  const n = deload ? Math.ceil(p.sets / 2) : p.sets;
  const t = nextTarget(p.ex, n);
  return { uid: uid(), ex: p.ex, g: p.g || null, baseSets: p.sets, note: t.note || '', up: !!t.up, log: t.reps.map(r => ({ w: t.w, r, tw: t.w, tr: r, done: false })) };
}
function startSession(day) {
  S.current = { id: uid(), day, start: Date.now(), deload: false, waist: null, bw: null, items: S.plan[day].map(p => buildItem(p, false)) };
  save(); requestWake(); go('session');
}
function rebuildItem(it, deload) {
  const p = { ex: it.ex, sets: it.baseSets, g: it.g };
  const fresh = buildItem(p, deload);
  const done = it.log.filter(l => l.done);
  fresh.uid = it.uid;
  fresh.log = fresh.log.map((l, i) => done[i] || l);
  return fresh;
}

function finishSession() {
  const s = S.current;
  const anyDone = s.items.some(it => it.log.some(l => l.done));
  if (!anyDone) { if (confirm('No sets logged. Discard this workout?')) { S.current = null; save(); releaseWake(); go('home'); } return; }
  s.end = Date.now();
  s.items.forEach(it => { it.log = it.log.filter(l => l.done); });
  s.items = s.items.filter(it => it.log.length);
  const prs = findPRs(s);
  s.prs = prs;
  S.sessions.push(s);
  S.current = null;
  stopTimer();
  releaseWake();
  save().then(() => queueSync(s));
  lastSummaryId = s.id;
  go('summary');
}

function findPRs(s) {
  const out = [];
  for (const it of s.items) {
    const prev = exHistory(it.ex).filter(h => h.sid !== s.id);
    if (!prev.length) continue;
    const prevBest = Math.max(...prev.flatMap(h => h.sets.map(x => e1rm(x.w, x.r))));
    const prevTop = Math.max(...prev.flatMap(h => h.sets.map(x => x.w)));
    const best = Math.max(...it.log.map(x => e1rm(x.w, x.r)));
    const top = Math.max(...it.log.map(x => x.w));
    if (top > prevTop) out.push({ ex: it.ex, kind: 'Heaviest weight', val: `${top} kg` });
    else if (best > prevBest + 0.01) out.push({ ex: it.ex, kind: 'Best estimated 1RM', val: `${best.toFixed(1)} kg` });
  }
  return out;
}

// ---------- Sync to Google Sheets ----------
function sessionPayload(s) {
  const d = new Date(s.start);
  const pad = (x) => String(x).padStart(2, '0');
  return {
    id: s.id, date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
    day: DAYS[s.day], durationMin: Math.round(((s.end || s.start) - s.start) / 60000), deload: !!s.deload,
    waist: s.waist ?? '', bodyweight: s.bw ?? '',
    sets: s.items.flatMap(it => it.log.map((l, i) => ({ exercise: EX[it.ex].name, exId: it.ex, set: i + 1, weight: l.w, reps: l.r, targetWeight: l.tw ?? '', targetReps: l.tr ?? '' }))),
  };
}
async function queueSync(s) {
  const q = (await DB.get('syncQueue')) || [];
  q.push(sessionPayload(s));
  await DB.set('syncQueue', q);
  try { const reg = await navigator.serviceWorker?.ready; if (reg && reg.sync) await reg.sync.register('sync-workouts'); } catch (e) { /* no background sync */ }
  flushQueue();
}
async function postToSheet(url, sessions) {
  const body = JSON.stringify({ sessions });
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'Sheet error');
    return j;
  } catch (e) {
    if (e instanceof TypeError) { await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body }); return { ok: true, opaque: true }; }
    throw e;
  }
}
let syncing = false;
async function flushQueue(manual) {
  const url = S.settings.sheetUrl;
  if (syncing || !url) return;
  const q = (await DB.get('syncQueue')) || [];
  if (!q.length) { if (manual) toast('Everything is already synced'); return; }
  if (!navigator.onLine) { if (manual) toast('No internet right now'); return; }
  syncing = true;
  try {
    await postToSheet(url, q);
    const now = (await DB.get('syncQueue')) || [];
    await DB.set('syncQueue', now.filter(x => !q.some(y => y.id === x.id)));
    S.settings.lastSync = Date.now(); await save();
    if (manual) toast(`Synced ${q.length} workout${q.length > 1 ? 's' : ''} to Google Sheets`);
    if (current === 'settings' || current === 'home') render();
  } catch (e) { if (manual) toast('Sync failed: ' + e.message); }
  syncing = false;
}
window.addEventListener('online', () => flushQueue());

// ---------- Rest timer ----------
let timer = null; // {end, total, paused, left}
let timerInt = null;
function startTimer(sec) {
  timer = { end: Date.now() + sec * 1000, total: sec, paused: false, left: sec * 1000 };
  if (!timerInt) timerInt = setInterval(tick, 250);
  tick();
}
function stopTimer() { timer = null; clearInterval(timerInt); timerInt = null; renderTimer(); }
function adjTimer(d) {
  if (!timer) return;
  if (timer.paused) timer.left = Math.max(0, timer.left + d * 1000); else timer.end += d * 1000;
  timer.total = Math.max(1, timer.total + d);
  tick();
}
function pauseTimer() {
  if (!timer) return;
  if (timer.paused) { timer.end = Date.now() + timer.left; timer.paused = false; } else { timer.left = timer.end - Date.now(); timer.paused = true; }
  tick();
}
function tick() {
  if (!timer) return renderTimer();
  const left = timer.paused ? timer.left : timer.end - Date.now();
  if (left <= 0 && !timer.paused) { alarm(); stopTimer(); toast('Rest over. Next set!'); return; }
  renderTimer(left);
}
function renderTimer(left) {
  const el = $('#timer');
  if (!timer) { el.hidden = true; document.body.classList.remove('has-timer'); return; }
  el.hidden = false; document.body.classList.add('has-timer');
  const sec = Math.ceil(left / 1000), mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
  const pct = Math.max(0, Math.min(100, (left / (timer.total * 1000)) * 100));
  el.innerHTML = `<div class="tbar" style="width:${pct}%"></div>
    <button data-a="tadj" data-d="-15">−15s</button>
    <div class="tmain"><div class="tlabel">Rest</div><div class="ttime">${mm}:${ss}</div></div>
    <button data-a="tadj" data-d="15">+15s</button>
    <button data-a="tpause" aria-label="Pause">${timer.paused ? '▶' : '❚❚'}</button>
    <button data-a="tstop" aria-label="Skip rest">✕</button>`;
}
let audioCtx = null;
function alarm() {
  try { navigator.vibrate && navigator.vibrate([400, 150, 400, 150, 400]); } catch (e) { }
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(t => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.3, audioCtx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.2);
      o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.2);
    });
  } catch (e) { }
}

let wakeLock = null;
async function requestWake() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) { } }
function releaseWake() { try { wakeLock?.release(); } catch (e) { } wakeLock = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S?.current) requestWake(); });

// ---------- UI helpers ----------
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
}
function ago(ts) {
  if (!ts) return 'Never done';
  const d = Math.floor((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`;
}
function startOfDay(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
function weekStart(ts) { const d = new Date(startOfDay(ts)); const wd = (d.getDay() + 6) % 7; return d.getTime() - wd * DAY; }
function fmtDate(ts, opt) { return new Date(ts).toLocaleDateString(undefined, opt || { day: 'numeric', month: 'short' }); }
function muscleList(m) { return Object.entries(m).filter(([, f]) => f >= 1).map(([k]) => MUSCLES[k]).join(', '); }

// ---------- Charts (SVG, offline) ----------
function lineChart(series, opt = {}) {
  const all = series.flatMap(s => s.pts);
  if (all.length < 2) return `<div class="empty">Not enough data yet. Log a couple of sessions to see a graph.</div>`;
  const W = 340, H = 190, L = 40, R = 10, T = 12, B = 26;
  let minT = Math.min(...all.map(p => p.t)), maxT = Math.max(...all.map(p => p.t));
  if (maxT === minT) { minT -= DAY; maxT += DAY; }
  let minY = Math.min(...all.map(p => p.y)), maxY = Math.max(...all.map(p => p.y));
  const pad = (maxY - minY) * 0.12 || Math.max(1, maxY * 0.05);
  minY -= pad; maxY += pad;
  const x = t => L + (t - minT) / (maxT - minT) * (W - L - R);
  const y = v => T + (1 - (v - minY) / (maxY - minY)) * (H - T - B);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart">`;
  for (let i = 0; i <= 3; i++) {
    const v = minY + (maxY - minY) * i / 3, yy = y(v);
    s += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" class="grid"/><text x="${L - 6}" y="${yy + 4}" class="axl" text-anchor="end">${v >= 100 ? Math.round(v) : v.toFixed(1)}</text>`;
  }
  s += `<text x="${L}" y="${H - 6}" class="axl">${fmtDate(minT)}</text><text x="${W - R}" y="${H - 6}" class="axl" text-anchor="end">${fmtDate(maxT)}</text>`;
  for (const se of series) {
    const pts = se.pts.slice().sort((a, b) => a.t - b.t);
    if (se.line !== false && pts.length > 1) s += `<polyline fill="none" stroke="${se.color}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map(p => `${x(p.t).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ')}"/>`;
    if (se.dots !== false) pts.forEach(p => { s += `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="${se.r || 3.5}" fill="${se.color}" opacity="${se.op || 1}"/>`; });
  }
  return s + '</svg>';
}
function rangeFilter(pts, range) {
  if (range === 'all') return pts;
  const cut = Date.now() - (range === '3m' ? 91 : 182) * DAY;
  return pts.filter(p => p.t >= cut);
}
function exSeries(exId, metric) {
  return exHistory(exId).map(h => ({
    t: h.date,
    y: metric === 'e1rm' ? Math.max(...h.sets.map(s => e1rm(s.w, s.r))) : metric === 'top' ? Math.max(...h.sets.map(s => s.w)) : h.sets.reduce((a, s) => a + s.w * s.r, 0),
  }));
}
function weeklyAvg(pts) {
  const g = {};
  pts.forEach(p => { const k = weekStart(p.t); (g[k] = g[k] || []).push(p.y); });
  return Object.entries(g).map(([k, v]) => ({ t: +k + 3 * DAY, y: v.reduce((a, b) => a + b, 0) / v.length }));
}
function segCtl(name, opts, val) {
  return `<div class="seg">${opts.map(([v, l]) => `<button data-a="seg" data-k="${name}" data-v="${v}" class="${v === val ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
function muscleBars(m, max, band) {
  const keys = Object.keys(MUSCLES);
  const mx = max || Math.max(4, ...Object.values(m));
  return `<div class="mbars">${keys.map(k => {
    const v = m[k] || 0; const pct = Math.min(100, v / mx * 100);
    let cls = '';
    if (band) cls = v < band[0] ? 'low' : v > band[1] ? 'high' : 'ok';
    return `<div class="mrow"><span class="mname">${MUSCLES[k].replace(' (lats & upper back)', '')}</span><div class="mtrack">${band ? `<div class="mband" style="left:${band[0] / mx * 100}%;width:${(band[1] - band[0]) / mx * 100}%"></div>` : ''}<div class="mfill ${cls}" style="width:${pct}%"></div></div><span class="mval">${+v.toFixed(1)}</span></div>`;
  }).join('')}</div>`;
}

// ---------- Screens ----------
let current = 'home';
let lastSummaryId = null;
const ui = { prog: 'ex', progEx: null, metric: 'e1rm', range: '3m', bodyRange: '3m', bodyShow: 'waist', detailRange: 'all', detailMetric: 'e1rm', planDay: 'UA' };

function go(screen) { current = screen; render(); window.scrollTo(0, 0); }

function render() {
  const app = $('#app');
  const fn = { home: viewHome, session: viewSession, summary: viewSummary, progress: viewProgress, plan: viewPlan, settings: viewSettings }[current];
  app.innerHTML = fn();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.go === current || (current === 'session' && b.dataset.go === 'home') || (current === 'summary' && b.dataset.go === 'home')));
  renderTimer(timer ? (timer.paused ? timer.left : timer.end - Date.now()) : 0);
}

function lastDone(day) { const s = S.sessions.filter(x => x.day === day); return s.length ? s[s.length - 1].start : null; }

function viewHome() {
  const order = ['UA', 'LA', 'UB', 'LB'];
  let next = order[0];
  if (S.sessions.length) { const lastDay = S.sessions[S.sessions.length - 1].day; next = order[(order.indexOf(lastDay) + 1) % 4]; }
  let banner = '';
  if (S.current) banner += `<div class="card resume"><div><b>Workout in progress</b><div class="sub">${DAYS[S.current.day]}, started ${new Date(S.current.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div></div><button class="btn primary" data-a="resume">Resume</button></div>`;
  const needBackup = S.sessions.length && !S.settings.sheetUrl && (!S.settings.lastExport || Date.now() - S.settings.lastExport > 7 * DAY);
  if (needBackup) banner += `<div class="card warn"><b>Back up your data</b><div class="sub">It's been over a week since your last backup. Your logs only live on this phone.</div><button class="btn" data-a="export">Export backup now</button></div>`;
  const cards = order.map(d => {
    const items = S.plan[d];
    return `<button class="daycard ${d === next ? 'next' : ''}" data-a="start" data-day="${d}">
      ${d === next ? '<span class="pill">Up next</span>' : ''}
      <div class="dname">${DAYS[d]}</div>
      <div class="sub">${items.length} exercises · ${ago(lastDone(d))}</div>
      <div class="dlist">${items.slice(0, 4).map(i => esc(EX[i.ex].name)).join(' · ')}${items.length > 4 ? ' …' : ''}</div>
    </button>`;
  }).join('');
  return `<header><h1>Which workout today?</h1></header>${banner}<div class="days">${cards}</div>`;
}

function targetText(it) {
  const t = it.log;
  const w = t[0].tw;
  const unit = EX[it.ex].perSide ? ' (per leg)' : '';
  return `${w ? fmtW(w) + ' kg × ' : ''}${t.map(l => l.tr).join(' / ')} reps${unit}`;
}
function warmupText(it, idx, s) {
  if (idx !== 0) return '';
  const e = EX[it.ex];
  if (!['heavy', 'compound'].includes(e.cat)) return '';
  const w = it.log[0].w || it.log[0].tw;
  if (!w) return '';
  const c = cfg(it.ex), rd = v => Math.max(0, Math.round(v / c.inc) * c.inc);
  return `<div class="warm">Warm-up: ${rd(w * 0.5)} kg × 8, then ${rd(w * 0.75)} kg × 4 (not logged)</div>`;
}

function viewSession() {
  const s = S.current;
  if (!s) return viewHome();
  const mins = Math.floor((Date.now() - s.start) / 60000);
  const done = s.items.reduce((a, it) => a + it.log.filter(l => l.done).length, 0), total = s.items.reduce((a, it) => a + it.log.length, 0);
  const items = s.items.map((it, idx) => {
    const e = EX[it.ex], c = cfg(it.ex);
    const gTag = it.g ? `<span class="pill ss">Superset ${it.g}</span>` : '';
    const rows = it.log.map((l, i) => `
      <div class="setrow ${l.done ? 'done' : ''}">
        <span class="sn">${i + 1}</span>
        <input type="number" inputmode="decimal" step="any" class="inp w" data-a="w" data-u="${it.uid}" data-i="${i}" value="${l.w ?? ''}" placeholder="kg" ${l.done ? 'disabled' : ''}>
        <span class="x">kg ×</span>
        <input type="number" inputmode="numeric" class="inp r" data-a="r" data-u="${it.uid}" data-i="${i}" value="${l.r ?? ''}" ${l.done ? 'disabled' : ''}>
        <span class="tgt">${l.tr != null ? 'target ' + l.tr : ''}</span>
        <button class="chk" data-a="done" data-u="${it.uid}" data-i="${i}" aria-label="Mark set done">${l.done ? '✓' : ''}</button>
      </div>`).join('');
    return `<div class="card ex ${it.log.every(l => l.done) ? 'complete' : ''}">
      <div class="exhead">
        <button class="exname" data-a="detail" data-ex="${it.ex}">${esc(e.name)} <span class="info">ⓘ</span></button>
        <div class="exbtns">
          <button data-a="mv" data-u="${it.uid}" data-d="-1" aria-label="Move up">▲</button>
          <button data-a="mv" data-u="${it.uid}" data-d="1" aria-label="Move down">▼</button>
          <button data-a="swap" data-u="${it.uid}" aria-label="Swap exercise">⇄</button>
        </div>
      </div>
      <div class="sub">${gTag} ${esc(muscleList(e.m))} · rest ${Math.round(c.rest / 60 * 10) / 10} min</div>
      <div class="target ${it.up ? 'up' : ''}">Target: ${targetText(it)}</div>
      ${it.note ? `<div class="note">${esc(it.note)}</div>` : ''}
      ${warmupText(it, idx, s)}
      ${rows}
    </div>`;
  }).join('');
  return `<header class="row"><div><h1>${DAYS[s.day]}</h1><div class="sub">${mins} min · ${done}/${total} sets</div></div><button class="btn primary" data-a="finish">Finish</button></header>
    <div class="card body">
      <div class="bodyrow"><label>Waist (cm)<input type="number" inputmode="decimal" step="any" class="inp" data-a="waist" value="${s.waist ?? ''}" placeholder="optional"></label>
      <label>Bodyweight (kg)<input type="number" inputmode="decimal" step="any" class="inp" data-a="bw" value="${s.bw ?? ''}" placeholder="optional"></label></div>
      <label class="tog"><input type="checkbox" data-a="deload" ${s.deload ? 'checked' : ''}> Deload session (half the sets, doesn't affect progression)</label>
    </div>
    ${items}
    <button class="btn wide" data-a="finish">Finish workout</button>
    <button class="btn wide ghost" data-a="discard">Discard workout</button>`;
}

function viewSummary() {
  const s = S.sessions.find(x => x.id === lastSummaryId) || S.sessions[S.sessions.length - 1];
  if (!s) return viewHome();
  const st = sessionStats(s);
  const dur = Math.round(((s.end || s.start) - s.start) / 60000);
  const prs = (s.prs || []).map(p => `<div class="pr">🏆 <b>${esc(EX[p.ex].name)}</b>: ${p.kind} ${p.val}</div>`).join('');
  const list = s.items.map(it => `<div class="sline"><span>${esc(EX[it.ex].name)}</span><span>${it.log.map(l => `${fmtW(l.w)}×${l.r}`).join(', ')}</span></div>`).join('');
  return `<header><h1>Workout done</h1><div class="sub">${DAYS[s.day]} · ${fmtDate(s.start, { weekday: 'short', day: 'numeric', month: 'short' })}</div></header>
    <div class="stats"><div><b>${dur}</b><span>minutes</span></div><div><b>${st.sets}</b><span>sets</span></div><div><b>${Math.round(st.volume).toLocaleString()}</b><span>kg volume</span></div></div>
    ${prs ? `<div class="card">${prs}</div>` : ''}
    <div class="card"><h3>Sets per muscle this workout</h3><div class="sub">Main target counts 1 set, helper muscles count ½.</div>${muscleBars(st.muscles, 8)}</div>
    <div class="card"><h3>What you did</h3>${list}</div>
    ${s.deload ? '<div class="card sub">Deload session: not used for progression.</div>' : ''}
    <button class="btn primary wide" data-a="gohome">Done</button>`;
}

function viewProgress() {
  let body = '';
  if (ui.prog === 'ex') {
    const used = Object.keys(EX).filter(id => exHistory(id).length).sort((a, b) => EX[a].name.localeCompare(EX[b].name));
    if (!used.length) body = `<div class="empty">No workouts logged yet.</div>`;
    else {
      if (!used.includes(ui.progEx)) ui.progEx = used[0];
      const pts = rangeFilter(exSeries(ui.progEx, ui.metric), ui.range);
      const h = exHistory(ui.progEx).slice(-8).reverse();
      body = `<select class="inp sel" data-a="progEx">${used.map(id => `<option value="${id}" ${id === ui.progEx ? 'selected' : ''}>${esc(EX[id].name)}</option>`).join('')}</select>
        ${segCtl('metric', [['e1rm', 'Est. 1RM'], ['top', 'Top weight'], ['vol', 'Volume']], ui.metric)}
        ${segCtl('range', [['3m', '3 months'], ['6m', '6 months'], ['all', 'All time']], ui.range)}
        <div class="card">${lineChart([{ pts, color: '#4F9CF0' }])}<div class="sub">${ui.metric === 'e1rm' ? 'Estimated one-rep max from your best set. It goes up when you get stronger, whatever the rep count.' : ui.metric === 'top' ? 'Heaviest weight you used each session.' : 'Total kg lifted (weight × reps, all sets).'}</div></div>
        <div class="card"><h3>Recent sessions</h3>${h.map(x => `<div class="sline"><span>${fmtDate(x.date)}${x.deload ? ' (deload)' : ''}</span><span>${x.sets.map(s => `${fmtW(s.w)}×${s.r}`).join(', ')}</span></div>`).join('')}</div>`;
    }
  } else if (ui.prog === 'body') {
    const key = ui.bodyShow === 'waist' ? 'waist' : 'bw';
    const raw = S.sessions.filter(s => s[key] > 0).map(s => ({ t: s.start, y: +s[key] }));
    const pts = rangeFilter(raw, ui.bodyRange);
    const avg = weeklyAvg(pts);
    body = `${segCtl('bodyShow', [['waist', 'Waist'], ['bw', 'Bodyweight']], ui.bodyShow)}
      ${segCtl('bodyRange', [['3m', '3 months'], ['6m', '6 months'], ['all', 'All time']], ui.bodyRange)}
      <div class="card">${lineChart([{ pts, color: '#8A8A85', line: false, r: 3, op: .7 }, { pts: avg, color: ui.bodyShow === 'waist' ? '#2EC48E' : '#F0A04F', dots: true }])}
      <div class="sub">Grey dots are single measurements, the line is your weekly average.</div></div>
      <div class="card"><h3>Entries</h3>${raw.slice(-10).reverse().map(p => `<div class="sline"><span>${fmtDate(p.t)}</span><span>${p.y} ${key === 'waist' ? 'cm' : 'kg'}</span></div>`).join('') || '<div class="sub">Enter waist or bodyweight at the top of a workout.</div>'}</div>`;
  } else {
    const ws = weekStart(Date.now());
    const sum = (from, to) => { const m = {}; S.sessions.filter(s => s.start >= from && s.start < to).forEach(s => { for (const [k, v] of Object.entries(sessionStats(s).muscles)) m[k] = (m[k] || 0) + v; }); return m; };
    const recent = S.sessions.slice(-10).reverse();
    body = `<div class="card"><h3>This week</h3><div class="sub">Green = in the 10–20 sets/week range. Blue band shows the range.</div>${muscleBars(sum(ws, ws + 7 * DAY), 24, [10, 20])}</div>
      <div class="card"><h3>Last week</h3>${muscleBars(sum(ws - 7 * DAY, ws), 24, [10, 20])}</div>
      <div class="card"><h3>Past workouts</h3>${recent.map(s => `<button class="sline link" data-a="sum" data-id="${s.id}"><span>${fmtDate(s.start)} · ${DAYS[s.day]}</span><span>${sessionStats(s).sets} sets ›</span></button>`).join('') || '<div class="sub">None yet.</div>'}</div>`;
  }
  return `<header><h1>Progress</h1></header>${segCtl('prog', [['ex', 'Exercises'], ['body', 'Body'], ['mus', 'Muscles']], ui.prog)}${body}`;
}

function viewPlan() {
  const d = ui.planDay;
  const items = S.plan[d].map((p, i) => `<div class="card prow">
      <button class="exname" data-a="detail" data-ex="${p.ex}">${esc(EX[p.ex].name)} <span class="info">ⓘ</span></button>
      <div class="sub">${p.g ? `<span class="pill ss">Superset ${p.g}</span> ` : ''}${cfg(p.ex).repMin}–${cfg(p.ex).repMax} reps</div>
      <div class="pctl">
        <span class="sets"><button data-a="psets" data-i="${i}" data-d="-1">−</button> ${p.sets} sets <button data-a="psets" data-i="${i}" data-d="1">+</button></span>
        <button data-a="pmv" data-i="${i}" data-d="-1">▲</button><button data-a="pmv" data-i="${i}" data-d="1">▼</button>
        <button data-a="pswap" data-i="${i}">Swap</button>
      </div></div>`).join('');
  return `<header><h1>My plan</h1><div class="sub">Changes here apply to every future workout.</div></header>
    ${segCtl('planDay', Object.entries(DAYS), d)}${items}
    <button class="btn wide ghost" data-a="resetplan">Reset this day to the default plan</button>`;
}

function viewSettings() {
  const st = S.settings;
  return `<header><h1>Settings</h1></header>
    <div class="card"><h3>Google Sheets sync</h3>
      <div class="sub">Paste the web app address from your Google Sheet's script. Workouts upload automatically when your phone has internet.</div>
      <input class="inp full" data-a="sheetUrl" value="${esc(st.sheetUrl)}" placeholder="https://script.google.com/macros/s/.../exec">
      <div class="sub" id="syncstat">Last sync: ${st.lastSync ? new Date(st.lastSync).toLocaleString() : 'never'} · <span id="qcount">…</span></div>
      <button class="btn" data-a="syncnow">Sync now</button>
    </div>
    <div class="card"><h3>Backup</h3>
      <div class="sub">Saves all your data (workouts, settings, photos) into one file you can keep in Google Drive. Last export: ${st.lastExport ? new Date(st.lastExport).toLocaleDateString() : 'never'}.</div>
      <button class="btn" data-a="export">Export backup</button>
      <label class="btn">Import backup<input type="file" accept=".json,application/json" data-a="import" hidden></label>
    </div>
    <div class="card"><h3>About</h3><div class="sub">Gym Log v1. Your data stays on this phone, plus Google Sheets if you connect it. Progression: add a rep to one set each session until every set hits the top of the range, then add weight and drop back to the bottom.</div></div>`;
}

// ---------- Exercise detail ----------
async function openDetail(exId) {
  const e = EX[exId], d = DESC[exId], c = cfg(exId);
  const photo = await DB.get('photo:' + exId);
  const pts = rangeFilter(exSeries(exId, ui.detailMetric), ui.detailRange);
  const vid = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(e.name + ' proper form');
  const m = $('#modal');
  m.innerHTML = `<div class="sheet">
    <div class="shead"><h2>${esc(e.name)}</h2><button class="close" data-a="close">✕</button></div>
    <div class="sub">Works: ${Object.entries(e.m).map(([k, f]) => `${MUSCLES[k]}${f < 1 ? ' (helper)' : ''}`).join(', ')}</div>
    ${illustrationHTML(exId)}
    ${navigator.onLine ? `<a class="btn wide" href="${vid}" target="_blank" rel="noopener">▶ Watch videos (YouTube)</a>` : ''}
    <div class="card desc">
      <h3>Setup</h3><p>${esc(d.setup)}</p>
      <h3>How to do it</h3><ol>${d.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
      <h3>What you should feel</h3><p>${esc(d.feel)}</p>
      <h3>Common mistakes</h3><ul>${d.mistakes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${d.tip ? `<p class="tip">💡 ${esc(d.tip)}</p>` : ''}
    </div>
    <div class="card"><h3>My photo</h3>
      ${photo ? `<img class="myphoto" src="${photo}" alt="My photo of ${esc(e.name)}">` : '<div class="sub">Take a photo of the machine at your gym or your setup.</div>'}
      <label class="btn">${photo ? 'Replace photo' : 'Add photo'}<input type="file" accept="image/*" capture="environment" data-a="photo" data-ex="${exId}" hidden></label>
      ${photo ? `<button class="btn ghost" data-a="delphoto" data-ex="${exId}">Remove</button>` : ''}
    </div>
    <div class="card"><h3>Machine notes</h3><textarea class="inp full" rows="2" data-a="notes" data-ex="${exId}" placeholder="e.g. seat 4, pad at notch 3">${esc(c.notes)}</textarea></div>
    <div class="card"><h3>Progress</h3>
      ${segCtl('detailMetric', [['e1rm', 'Est. 1RM'], ['top', 'Top weight'], ['vol', 'Volume']], ui.detailMetric)}
      ${segCtl('detailRange', [['3m', '3 months'], ['6m', '6 months'], ['all', 'All time']], ui.detailRange)}
      ${lineChart([{ pts, color: '#4F9CF0' }])}
    </div>
    <div class="card"><h3>Settings for this exercise</h3>
      <div class="grid2">
        <label>Min reps<input type="number" class="inp" data-a="cfg" data-k="repMin" data-ex="${exId}" value="${c.repMin}"></label>
        <label>Max reps<input type="number" class="inp" data-a="cfg" data-k="repMax" data-ex="${exId}" value="${c.repMax}"></label>
        <label>Weight jump (kg)<input type="number" step="any" class="inp" data-a="cfg" data-k="inc" data-ex="${exId}" value="${c.inc}"></label>
        <label>Rest (seconds)<input type="number" class="inp" data-a="cfg" data-k="rest" data-ex="${exId}" value="${c.rest}"></label>
      </div>
      <div class="sub">Changes apply from the next time you start this exercise.</div>
    </div>
  </div>`;
  m.hidden = false; m.dataset.ex = exId; document.body.classList.add('modal-open');
}
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; document.body.classList.remove('modal-open'); }

function openSwap(onPick, currentEx, allowAlways) {
  const e = EX[currentEx];
  const alts = e.alts.filter(a => EX[a]);
  const groupKey = Object.keys(e.m).find(k => e.m[k] >= 1);
  const others = Object.keys(EX).filter(id => id !== currentEx && !alts.includes(id) && EX[id].m[groupKey] >= 1);
  const btn = (id) => `<button class="altbtn" data-a="pick" data-ex="${id}"><b>${esc(EX[id].name)}</b><span class="sub">${esc(muscleList(EX[id].m))}</span></button>`;
  const m = $('#modal');
  m.innerHTML = `<div class="sheet"><div class="shead"><h2>Swap ${esc(e.name)}</h2><button class="close" data-a="close">✕</button></div>
    ${allowAlways ? `<label class="tog"><input type="checkbox" id="swapAlways"> Also change it in my plan for future workouts</label>` : ''}
    <h3>Best alternatives</h3>${alts.map(btn).join('') || '<div class="sub">No direct alternatives.</div>'}
    ${others.length ? `<h3>Other ${MUSCLES[groupKey]} exercises</h3>${others.map(btn).join('')}` : ''}</div>`;
  m.hidden = false; document.body.classList.add('modal-open');
  m._onPick = onPick;
}

// ---------- Photo ----------
function resizeImage(file) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 900, sc = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = img.width * sc; c.height = img.height * sc;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = rej; img.src = url;
  });
}

// ---------- Export / import ----------
async function exportData() {
  const keys = await DB.keys();
  const photos = {};
  for (const k of keys) if (String(k).startsWith('photo:')) photos[k.slice(6)] = await DB.get(k);
  const blob = new Blob([JSON.stringify({ app: 'gymlog', version: 1, exportedAt: new Date().toISOString(), state: S, photos })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `gymlog-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  S.settings.lastExport = Date.now(); await save();
  toast('Backup saved to Downloads. Copy it to Google Drive to be safe.');
  render();
}
async function importData(file) {
  try {
    const j = JSON.parse(await file.text());
    if (j.app !== 'gymlog' || !j.state) throw new Error('Not a Gym Log backup');
    if (!confirm(`Replace all current data with this backup from ${j.exportedAt?.slice(0, 10)}? (${j.state.sessions.length} workouts)`)) return;
    S = Object.assign(freshState(), j.state);
    for (const [k, v] of Object.entries(j.photos || {})) await DB.set('photo:' + k, v);
    await save(); toast('Backup restored'); go('home');
  } catch (e) { alert('Could not import: ' + e.message); }
}

// ---------- Events ----------
function findItem(u) { return S.current.items.find(x => x.uid === u); }

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-a]');
  const nav = ev.target.closest('nav [data-go]');
  if (nav) { go(nav.dataset.go === 'home' && S.current ? 'session' : nav.dataset.go); return; }
  if (!b) { if (ev.target.id === 'modal') closeModal(); return; }
  const a = b.dataset.a;
  const s = S.current;
  switch (a) {
    case 'start':
      if (S.current) { if (S.current.day !== b.dataset.day && !confirm('You have a workout in progress. Discard it and start a new one?')) return; if (S.current.day === b.dataset.day) return go('session'); }
      startSession(b.dataset.day); break;
    case 'resume': requestWake(); go('session'); break;
    case 'gohome': go('home'); break;
    case 'done': {
      const it = findItem(b.dataset.u), i = +b.dataset.i, l = it.log[i];
      if (l.done) { l.done = false; save(); render(); return; }
      if (!(l.w > 0) || !(l.r > 0)) { toast('Enter weight and reps first'); return; }
      l.done = true; save();
      const partners = it.g ? s.items.filter(x => x.g === it.g && x.uid !== it.uid && x.log[i] && !x.log[i].done) : [];
      if (partners.length) { stopTimer(); toast(`Superset: now ${EX[partners[0].ex].name}, set ${i + 1}`); }
      else {
        const grp = it.g ? s.items.filter(x => x.g === it.g) : [it];
        const rest = Math.max(...grp.map(x => cfg(x.ex).rest));
        const allDone = s.items.every(x => x.log.every(z => z.done));
        if (!allDone) startTimer(rest);
      }
      render(); break;
    }
    case 'mv': {
      const i = s.items.findIndex(x => x.uid === b.dataset.u), j = i + +b.dataset.d;
      if (j < 0 || j >= s.items.length) return;
      [s.items[i], s.items[j]] = [s.items[j], s.items[i]]; save(); render(); break;
    }
    case 'swap': {
      const it = findItem(b.dataset.u);
      if (it.log.some(l => l.done)) { toast('You already logged sets for this one'); return; }
      openSwap((newEx, always) => {
        if (always) { const p = S.plan[s.day].find(p => p.ex === it.ex); if (p) p.ex = newEx; }
        const fresh = rebuildItem({ ...it, ex: newEx, log: [] }, s.deload);
        Object.assign(it, fresh, { uid: it.uid });
        save(); closeModal(); render();
      }, it.ex, true);
      break;
    }
    case 'pick': { const m = $('#modal'); const always = $('#swapAlways')?.checked; m._onPick(b.dataset.ex, always); break; }
    case 'detail': openDetail(b.dataset.ex); break;
    case 'close': closeModal(); render(); break;
    case 'finish': if (confirm('Finish and save this workout?')) finishSession(); break;
    case 'discard': if (confirm('Discard this workout? Nothing will be saved.')) { S.current = null; stopTimer(); releaseWake(); save(); go('home'); } break;
    case 'tadj': adjTimer(+b.dataset.d); break;
    case 'tpause': pauseTimer(); break;
    case 'tstop': stopTimer(); break;
    case 'seg': {
      ui[b.dataset.k] = b.dataset.v;
      if (!$('#modal').hidden && $('#modal').dataset.ex && b.dataset.k.startsWith('detail')) openDetail($('#modal').dataset.ex); else render();
      break;
    }
    case 'sum': lastSummaryId = b.dataset.id; go('summary'); break;
    case 'psets': { const p = S.plan[ui.planDay][+b.dataset.i]; p.sets = Math.max(1, Math.min(8, p.sets + +b.dataset.d)); save(); render(); break; }
    case 'pmv': { const arr = S.plan[ui.planDay], i = +b.dataset.i, j = i + +b.dataset.d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; save(); render(); break; }
    case 'pswap': { const p = S.plan[ui.planDay][+b.dataset.i]; openSwap((newEx) => { p.ex = newEx; save(); closeModal(); render(); }, p.ex, false); break; }
    case 'resetplan': if (confirm(`Reset ${DAYS[ui.planDay]} to the default plan?`)) { S.plan[ui.planDay] = JSON.parse(JSON.stringify(DEFAULT_PLAN[ui.planDay])); save(); render(); } break;
    case 'export': exportData(); break;
    case 'syncnow': flushQueue(true); break;
    case 'delphoto': await DB.del('photo:' + b.dataset.ex); openDetail(b.dataset.ex); break;
  }
});

document.addEventListener('input', (ev) => {
  const t = ev.target, a = t.dataset?.a;
  if (!a) return;
  const s = S.current;
  if (a === 'w' || a === 'r') {
    const it = findItem(t.dataset.u), i = +t.dataset.i;
    const v = t.value === '' ? null : +t.value;
    if (a === 'w') {
      const old = it.log[i].w; it.log[i].w = v;
      for (let j = i + 1; j < it.log.length; j++) if (!it.log[j].done && it.log[j].w === old) { it.log[j].w = v; const el = document.querySelector(`[data-a="w"][data-u="${it.uid}"][data-i="${j}"]`); if (el) el.value = v ?? ''; }
    } else it.log[i].r = v;
    save();
  } else if (a === 'waist' || a === 'bw') { s[a] = t.value === '' ? null : +t.value; save(); }
  else if (a === 'notes') setCfg(t.dataset.ex, { notes: t.value });
  else if (a === 'sheetUrl') { S.settings.sheetUrl = t.value.trim(); DB.set('sheetUrl', S.settings.sheetUrl); save(); }
});

document.addEventListener('change', async (ev) => {
  const t = ev.target, a = t.dataset?.a;
  if (a === 'deload') {
    const s = S.current; s.deload = t.checked;
    s.items = s.items.map(it => rebuildItem(it, s.deload)); save(); render();
  } else if (a === 'cfg') {
    const v = +t.value; if (!(v > 0)) return;
    const c = cfg(t.dataset.ex), k = t.dataset.k;
    if (k === 'repMax' && v <= c.repMin) { toast('Max must be above min'); t.value = c.repMax; return; }
    if (k === 'repMin' && v >= c.repMax) { toast('Min must be below max'); t.value = c.repMin; return; }
    setCfg(t.dataset.ex, { [k]: v }); toast('Saved');
  } else if (a === 'progEx') { ui.progEx = t.value; render(); }
  else if (a === 'photo' && t.files[0]) { const d = await resizeImage(t.files[0]); await DB.set('photo:' + t.dataset.ex, d); openDetail(t.dataset.ex); }
  else if (a === 'import' && t.files[0]) importData(t.files[0]);
});

// keep session clock fresh
setInterval(() => { if (current === 'session' && !document.activeElement?.matches('input,textarea')) { const sub = $('header .sub'); if (sub && S.current) { const mins = Math.floor((Date.now() - S.current.start) / 60000); sub.textContent = sub.textContent.replace(/^\d+ min/, mins + ' min'); } } }, 30000);

// ---------- Boot ----------
(async function boot() {
  await DB.open();
  S = (await DB.get('state')) || freshState();
  S.settings = Object.assign({ sheetUrl: '', lastExport: null, lastSync: null }, S.settings);
  for (const d of Object.keys(DEFAULT_PLAN)) if (!S.plan[d]) S.plan[d] = JSON.parse(JSON.stringify(DEFAULT_PLAN[d]));
  await save();
  try { navigator.storage?.persist?.(); } catch (e) { }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
    navigator.serviceWorker.addEventListener('message', async (m) => { if (m.data === 'synced') { S.settings.lastSync = Date.now(); await save(); if (current === 'settings') render(); } });
  }
  go(S.current ? 'session' : 'home');
  if (S.current) requestWake();
  flushQueue();
  setInterval(async () => { if (current === 'settings') { const q = (await DB.get('syncQueue')) || []; const el = $('#qcount'); if (el) el.textContent = q.length ? `${q.length} workout${q.length > 1 ? 's' : ''} waiting to sync` : 'all synced'; } }, 1000);
})();
