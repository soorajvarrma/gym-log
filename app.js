// Recomp X app. Vanilla JS, data in IndexedDB, works offline.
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
async function save() { await DB.set('state', S); if (typeof scheduleWidget === 'function') scheduleWidget(); }

function cfg(exId) {
  const e = EX[exId], c = CATS[e.cat], o = S.exCfg[exId] || {};
  return { repMin: o.repMin ?? c.repMin, repMax: o.repMax ?? c.repMax, inc: o.inc ?? e.inc, rest: o.rest ?? c.rest, notes: o.notes || '', bar: o.bar ?? 20 };
}
// ---------- Loaded-bar diagram (black iron plates) ----------
const LOADED = new Set(['bench_bb', 'incline_bb', 'bb_ohp', 'ez_curl', 'squat_bb', 'smith_squat', 'rdl_bb']);
const PLATE_KG = [25, 20, 15, 10, 5, 2.5, 1.25];
const PLATE_SZ = { 25: [128, 20], 20: [128, 18], 15: [116, 16], 10: [100, 13], 5: [76, 10], 2.5: [60, 8], 1.25: [48, 6] };
function plateLoad(total, bar) {
  let side = (total - bar) / 2; const ps = [];
  if (!(side > 0)) return { ps, left: 0 };
  for (const p of PLATE_KG) while (side >= p - 1e-9) { ps.push(p); side = Math.round((side - p) * 1000) / 1000; }
  return { ps, left: side };
}
function curLoadWeight(it) {
  const l = it.log.find(x => !x.done) || it.log[it.log.length - 1];
  return l.w || l.tw || it.log[0].w || it.log[0].tw || null;
}
function loadHTML(it) {
  if (!LOADED.has(it.ex)) return '';
  const bar = cfg(it.ex).bar, w = curLoadWeight(it);
  if (!w) return `<div class="load" id="load-${it.uid}"><div class="lhead"><span class="lsub">Enter a weight to see which plates to load on the ${bar} kg bar.</span></div></div>`;
  const { ps, left } = plateLoad(w, bar);
  const fmt = v => String(+v.toFixed(2));
  const plates = ps.map(p => `<span class="lp" style="height:${PLATE_SZ[p][0]}px;width:${PLATE_SZ[p][1]}px"></span>`).join('');
  const each = ps.length ? `Each side: ${ps.map(fmt).join(' + ')} kg` : (w <= bar ? 'Just the empty bar' : '');
  const extra = left > 0 ? ` <span class="lwarn">${fmt(left)} kg per side can't be made with standard plates.</span>` : '';
  return `<div class="load" id="load-${it.uid}">
    <div class="lhead"><span class="lkg">${fmt(w)}<small> kg</small></span><span class="lsub">${bar} kg bar</span></div>
    <div class="lbar" role="img" aria-label="${each || 'Empty bar'}"><span class="lshaft"></span><span class="lsleeve"></span><span class="lfill"></span><span class="lcollar"></span><span class="lplates">${plates}</span><span class="lcollar sm"></span><span class="lend"></span></div>
    <div class="lsub">${each}${extra}</div></div>`;
}
function refreshLoad(uid) {
  const el = document.getElementById('load-' + uid), it = findItem(uid);
  if (el && it) el.outerHTML = loadHTML(it);
}

function setCfg(exId, patch) { S.exCfg[exId] = Object.assign({}, S.exCfg[exId] || {}, patch); save(); }

// ---------- History & progression ----------
function exHistory(exId) {
  const out = [];
  for (const s of S.sessions) {
    for (const it of s.items) {
      if (it.ex !== exId) continue;
      const sets = it.log.filter(l => l.done && l.w > 0 && l.r > 0);
      if (sets.length) out.push({ date: s.start, deload: s.deload, sets, sid: s.id, partial: it.planned != null && sets.length < it.planned });
    }
  }
  return out.sort((a, b) => a.date - b.date);
}

function nextTarget(exId, n) {
  const c = cfg(exId);
  const h = exHistory(exId).filter(x => !x.deload && !x.partial);
  if (!h.length) {
    const part = exHistory(exId).filter(x => !x.deload).pop();
    if (part) { const reps = part.sets.map(x => x.tr ?? c.repMin); while (reps.length < n) reps.push(reps[reps.length - 1]); return { w: part.sets[0].tw ?? part.sets[0].w, reps: reps.slice(0, n), note: 'Not finished last time, so the target stays the same.' }; }
    return { w: null, reps: Array(n).fill(c.repMin), note: `First time: pick a weight you can do for about ${c.repMin}–${c.repMin + 2} good reps.` };
  }
  const lastAny = exHistory(exId).filter(x => !x.deload).pop();
  if (lastAny && lastAny.partial && lastAny.date > h[h.length - 1].date) {
    const ps = lastAny.sets, reps = ps.map(x => x.tr ?? c.repMin); while (reps.length < n) reps.push(reps[reps.length - 1]);
    return { w: ps[0].tw ?? ps[0].w, reps: reps.slice(0, n), note: 'Not finished last time, so the target stays the same.' };
  }
  const last = h[h.length - 1];
  const done = last.sets;
  const W = done[0].w;
  let R = done.map(x => x.r);
  while (R.length < n) R.push(R[R.length - 1]);
  R = R.slice(0, n);
  if (R.every(x => x >= c.repMax)) return { w: round(W + c.inc), reps: Array(n).fill(c.repMin), note: `You hit ${c.repMax} reps on every set. Weight goes up`, up: true };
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
  S.current = { id: uid(), day, start: null, started: false, slide: 0, deload: false, waist: null, bw: null, items: S.plan[day].map(p => buildItem(p, false)) };
  save(); go('session');
}
function beginWorkout(quiet) {
  const s = S.current; if (!s || s.started) return;
  s.started = true; s.start = Date.now(); save(); requestWake();
  if (!quiet) toast('Workout started. The clock is running.');
}
function fmtClock(ms) {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sec = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
function sessionScore(s) {
  const doneSets = s.items.flatMap(it => it.log.filter(l => l.done !== false));
  const planned = s.planned || doneSets.length || 1;
  const completion = Math.min(1, doneSets.length / planned);
  const withT = doneSets.filter(l => l.tr != null);
  const hit = withT.length ? withT.filter(l => l.r >= l.tr && (l.tw == null || l.w >= l.tw)).length / withT.length : 1;
  const vol = doneSets.reduce((a, l) => a + (l.w || 0) * (l.r || 0), 0);
  const prev = S.sessions.filter(x => x.day === s.day && x.id !== s.id && !x.deload && x.start < s.start).pop();
  const prevVol = prev ? prev.items.flatMap(it => it.log).reduce((a, l) => a + (l.w || 0) * (l.r || 0), 0) : 0;
  const volChange = prevVol ? (vol - prevVol) / prevVol : null;
  const volPts = volChange == null ? 1 : Math.max(0, Math.min(1, 0.5 + volChange * 5));
  const score = Math.round(100 * (0.4 * completion + 0.45 * hit + 0.15 * volPts));
  const label = score >= 90 ? 'Excellent session' : score >= 75 ? 'Solid session' : score >= 60 ? 'Decent session' : 'Tough day';
  return { score, label, completion, hit, volChange, prev, done: doneSets.length, planned };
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
  if (s.items.reduce((a, it) => a + it.log.filter(l => l.done).length, 0) < 3) return confirmFinish();
  if (!s.started) beginWorkout(true);
  s.end = Date.now();
  s.planned = s.items.reduce((a, it) => a + it.log.length, 0);
  s.items.forEach(it => { it.planned = it.log.length; it.log = it.log.filter(l => l.done); });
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
  if (prs.length) setTimeout(confetti, 250);
}

function confirmFinish() {
  const s = S.current; if (!s) return;
  const open = s.items.filter(it => it.log.some(l => !l.done));
  const doneSets = s.items.reduce((a, it) => a + it.log.filter(l => l.done).length, 0);
  const list = `<ul class="openlist">${open.map(it => `<li><b>${esc(EX[it.ex].name)}</b><span>${it.log.filter(l => l.done).length}/${it.log.length} sets</span></li>`).join('')}</ul>`;
  const m = $('#modal');
  if (doneSets < 3) {
    m.innerHTML = `<div class="dialog danger"><div class="dicon">!</div><h2>This workout will be scrapped</h2>
      <p class="sub">You've logged ${doneSets === 0 ? 'no sets' : doneSets === 1 ? 'only 1 set' : 'only 2 sets'}. A workout needs at least 3 logged sets to be saved, so finishing now deletes it. Nothing is saved, your targets don't change, and nothing is uploaded.</p>
      <button class="btn primary wide" data-a="keepgoing">Keep going</button>
      <button class="btn wide scrapbtn" data-a="scrap">Scrap workout</button></div>`;
  } else if (open.length) {
    m.innerHTML = `<div class="dialog"><h2>Finish early?</h2>
      <p class="sub">${open.length === 1 ? 'One exercise isn\'t' : `${open.length} exercises aren't`} finished. The sets you did are saved and uploaded. Unfinished exercises keep the same targets next time.</p>
      ${list}
      <button class="btn primary wide" data-a="savefinish">Finish and save</button>
      <button class="btn wide ghost" data-a="keepgoing">Keep going</button></div>`;
  } else {
    m.innerHTML = `<div class="dialog"><h2>Finish workout?</h2><p class="sub">All ${s.items.length} exercises are done. Your workout will be saved${S.settings.sheetUrl ? ' and uploaded to Google Sheets' : ''}.</p>
      <button class="btn primary wide" data-a="savefinish">Finish and save</button><button class="btn wide ghost" data-a="close">Not yet</button></div>`;
  }
  m.hidden = false; document.body.classList.add('modal-open');
}
function scrapSession() {
  closeModal(); stopTimer(); releaseWake();
  S.current = null; save();
  toast('Workout scrapped. Nothing was saved or uploaded.');
  go('home');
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
  if (!NATIVE) try { const reg = await navigator.serviceWorker?.ready; if (reg && reg.sync) await reg.sync.register('sync-workouts'); } catch (e) { /* no background sync */ }
  flushQueue();
}
async function postToSheet(url, sessions, days) {
  const body = JSON.stringify({ sessions, days: days || [] });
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
  const dq = (await DB.get('dayQueue')) || {};
  const days = Object.values(dq);
  if (!q.length && !days.length) { if (manual) toast('Everything is already synced'); return; }
  if (!navigator.onLine) { if (manual) toast('No internet right now'); return; }
  syncing = true;
  try {
    await postToSheet(url, q, days);
    const now = (await DB.get('syncQueue')) || [];
    await DB.set('syncQueue', now.filter(x => !q.some(y => y.id === x.id)));
    const dnow = (await DB.get('dayQueue')) || {};
    days.forEach(d => { if (JSON.stringify(dnow[d.date]) === JSON.stringify(d)) delete dnow[d.date]; });
    await DB.set('dayQueue', dnow);
    S.settings.lastSync = Date.now(); await save();
    if (manual) toast('Synced to Google Sheets');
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
  if (left <= 0 && !timer.paused) { alarm(); stopTimer(); toast('Rest over. Next set'); return; }
  renderTimer(left);
}
function renderTimer(left) {
  const el = $('#timer');
  if (!timer) { el.hidden = true; el.innerHTML = ''; document.body.classList.remove('has-timer'); return; }
  if (el.hidden || !el.querySelector('.tline')) {
    el.hidden = false; document.body.classList.add('has-timer');
    el.innerHTML = `<span class="tline"></span><span class="tlab">Rest</span><span id="tt">0:00</span><button data-a="tadj" data-d="-15" aria-label="Remove 15 seconds">−15</button><button data-a="tadj" data-d="15" aria-label="Add 15 seconds">+15</button><button data-a="tpause" id="tp" aria-label="Pause rest">Pause</button><button class="skip" data-a="tstop" aria-label="Skip rest">Skip</button>`;
  }
  const sec = Math.max(0, Math.ceil(left / 1000)), mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
  const frac = Math.max(0, Math.min(1, left / (timer.total * 1000)));
  el.querySelector('#tt').textContent = `${mm}:${ss}`;
  el.querySelector('.tline').style.width = (frac * 100) + '%';
  el.querySelector('#tp').textContent = timer.paused ? 'Resume' : 'Pause';
  el.classList.toggle('ending', sec <= 10 && !timer.paused);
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
function weekStart(ts) { const d = new Date(startOfDay(ts)); return d.getTime() - d.getDay() * DAY; }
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
    const P = pts.map(p => `${x(p.t).toFixed(1)},${y(p.y).toFixed(1)}`);
    if (se.line !== false && pts.length > 1) {
      const gid = 'g' + Math.random().toString(36).slice(2, 7);
      s += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${se.color}" stop-opacity=".35"/><stop offset="1" stop-color="${se.color}" stop-opacity="0"/></linearGradient></defs>`;
      s += `<polygon class="area" fill="url(#${gid})" points="${x(pts[0].t).toFixed(1)},${H - B} ${P.join(' ')} ${x(pts[pts.length - 1].t).toFixed(1)},${H - B}"/>`;
      s += `<polyline class="ln" pathLength="1" fill="none" stroke="${se.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" points="${P.join(' ')}"/>`;
    }
    if (se.dots !== false) pts.forEach((p, k) => { s += `<circle class="${se.line === false ? '' : 'dot'}" cx="${P[k].split(',')[0]}" cy="${P[k].split(',')[1]}" r="${se.r || 3.5}" fill="${se.color}" opacity="${se.op || 1}"/>`; });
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
function muscleBars(m, max, band, hideZero) {
  const keys = Object.keys(MUSCLES).filter(k => !hideZero || (m[k] || 0) > 0);
  const mx = max || Math.max(4, ...Object.values(m));
  return `<div class="mbars">${keys.map(k => {
    const v = m[k] || 0; const pct = Math.min(100, v / mx * 100);
    let cls = '';
    if (band) cls = v < band[0] ? 'low' : v > band[1] ? 'high' : 'ok';
    return `<div class="mrow" style="--i:${keys.indexOf(k)}"><span class="mname">${MUSCLES[k].replace(' (lats & upper back)', '')}</span><div class="mtrack">${band ? `<div class="mband" style="left:${band[0] / mx * 100}%;width:${(band[1] - band[0]) / mx * 100}%"></div>` : ''}<div class="mfill ${cls}" style="width:${pct}%;animation-delay:${keys.indexOf(k) * 40}ms"></div></div><span class="mval">${+v.toFixed(1)}</span></div>`;
  }).join('')}</div>`;
}

// ---------- Day colors (competition bumper plates) ----------
const DAYCOL = { UA: 'red', LA: 'blue', UB: 'yellow', LB: 'green' };
const HEX = { red: '#D8432F', blue: '#3156D3', yellow: '#E7B72B', green: '#2F9A63' };
function setDay(day) {
  const c = HEX[DAYCOL[day]] || HEX.red, st = document.documentElement.style;
  st.setProperty('--dayc', c);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#0A0B0E');
}
function plateSVG(day, cls = 'plate') {
  const c = HEX[DAYCOL[day]], dark = DAYCOL[day] === 'yellow' ? '#2a2100' : '#fff';
  const [a, b] = DAYS[day].split(' ');
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="${c}"/><circle cx="50" cy="50" r="40" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="2"/><circle cx="50" cy="50" r="15" fill="#191B1E"/><circle cx="50" cy="50" r="15" fill="none" stroke="#9BA1AB" stroke-width="3"/><text x="50" y="27" text-anchor="middle" font-family="Plex Mono,sans-serif" font-weight="700" font-size="15" fill="${dark}">${a.toUpperCase()}</text><text x="50" y="85" text-anchor="middle" font-family="Plex Mono,sans-serif" font-weight="700" font-size="17" fill="${dark}">${b}</text></svg>`;
}
let flash = null; // {u, i} the set just completed, for animation
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti';
  const cols = Object.values(HEX).concat('#EEECE6');
  for (let k = 0; k < 46; k++) {
    const i = document.createElement('i');
    i.style.cssText = `left:${Math.random() * 100}%;background:${cols[k % cols.length]};--x:${(Math.random() - .5) * 160}px;--r:${(Math.random() - .5) * 900}deg;--t:${1.6 + Math.random() * 1.4}s;--d:${Math.random() * .4}s`;
    box.appendChild(i);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 3600);
}
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

// ---------- Screens ----------
let current = 'home';
let lastSummaryId = null;
const ui = { prog: 'week', progEx: null, metric: 'e1rm', range: '3m', bodyRange: '3m', bodyShow: 'waist', detailRange: 'all', detailMetric: 'e1rm', planDay: 'UA' };

function go(screen) {
  if (screen !== 'session' && S.current && !S.current.started) { S.current = null; stopTimer(); save(); }
  current = screen; render(); window.scrollTo(0, 0);
  const app = $('#app'); app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter');
}
function nextDay() {
  const order = ['UA', 'LA', 'UB', 'LB'];
  if (!S.sessions.length) return 'UA';
  return order[(order.indexOf(S.sessions[S.sessions.length - 1].day) + 1) % 4];
}

function render() {
  const app = $('#app');
  const sum = current === 'summary' && (S.sessions.find(x => x.id === lastSummaryId) || S.sessions[S.sessions.length - 1]);
  setDay(current === 'session' && S.current ? S.current.day : sum ? sum.day : current === 'plan' ? ui.planDay : nextDay());
  const fn = { home: viewHome, session: viewSession, summary: viewSummary, progress: viewProgress, plan: viewPlan, settings: viewSettings, food: viewFood }[current];
  app.innerHTML = fn();
  if (current === 'session') setupSlider();
  if (current === 'summary') { const el = $('.sval b'); if (el && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const to = +el.dataset.count, t0 = performance.now(); const f = (t) => { const k = Math.min(1, (t - t0) / 1100); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); } }
  if (flash) setTimeout(() => { flash = null; }, 50);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.go === current || (current === 'session' && b.dataset.go === 'home') || (current === 'summary' && b.dataset.go === 'home')));
  renderTimer(timer ? (timer.paused ? timer.left : timer.end - Date.now()) : 0);
}

function lastDone(day) { const s = S.sessions.filter(x => x.day === day); return s.length ? s[s.length - 1].start : null; }

function viewHome() {
  const order = ['UA', 'LA', 'UB', 'LB'];
  const next = nextDay();
  let banner = '';
  if (S.current && S.current.started) banner += `<div class="card resume"><div><b>${DAYS[S.current.day]} in progress</b><div class="sub">Running for <span id="homeclock">${fmtClock(Date.now() - S.current.start)}</span></div></div><button class="btn primary" data-a="resume">Resume</button></div>`;
  if (window.UPDATE_URL) banner += `<a class="card upd" href="${window.UPDATE_URL}" target="_blank" rel="noopener"><b>Update available</b><span class="sub">Tap to download the new Recomp X app.</span></a>`;
  const rv = typeof unseenReview === 'function' && unseenReview();
  if (rv) banner += `<button class="card reviewready" data-a="openreview"><span class="rdot"></span><div><b>Your weekly review is ready</b><div class="sub">Week of ${fmtDate(fromKey(rv.week), { day: 'numeric', month: 'short' })}. Tap to read it.</div></div></button>`;
  const needBackup = S.sessions.length && !S.settings.sheetUrl && (!S.settings.lastExport || Date.now() - S.settings.lastExport > 7 * DAY);
  if (needBackup) banner += `<div class="card warn"><b>Back up your data</b><div class="sub">It's been over a week since your last backup. Your logs only live on this phone.</div><button class="btn" data-a="export">Export backup now</button></div>`;
  const open = ui.openDay;
  const wk = weekStart(Date.now());
  const doneDays = new Set(S.sessions.filter(x => x.start >= wk).map(x => x.day));
  const disc = (d, sz) => `<span class="disc" style="--c:${HEX[DAYCOL[d]]};--s:${sz}px" aria-hidden="true"></span>`;
  const list = order.map(d => {
    const it = S.plan[d], isNext = d === next;
    const nsets = it.reduce((a, x) => a + x.sets, 0);
    const mins = Math.round(it.reduce((a, x) => a + x.sets * (cfg(x.ex).rest + 45), 0) / 60 / 5) * 5;
    const names = it.map(i => esc(EX[i.ex].name));
    const shown = names.slice(0, 4).join(', ') + (names.length > 4 ? ` +${names.length - 4} more` : '');
    return `<article class="rcard ${isNext ? 'next' : ''}" style="--c:${HEX[DAYCOL[d]]}">
      <div class="rtop">${disc(d, 34)}<div class="rtitle"><b>${DAYS[d]}</b><div class="rmeta"><span>${it.length} exercises</span><span>${nsets} sets</span><span>About ${mins} min</span></div></div>${isNext ? '<span class="nexttag">Up next</span>' : ''}</div>
      <p class="rlist">${shown}</p>
      <div class="rfoot"><span class="rlast">${ago(lastDone(d))}</span><button class="hgo ${isNext ? '' : 'alt'}" data-a="start" data-day="${d}">${isNext ? 'Start workout' : 'Start'}</button></div>
    </article>`;
  }).join('');
  const slots = order.map(d => doneDays.has(d) ? disc(d, 14) : '<span class="slot" aria-hidden="true"></span>').join('');
  return `<div class="homehead"><h1>Workout</h1><div class="wk"><div class="wkdots">${slots}</div><span>${doneDays.size} of 4 this week</span></div></div>${banner}<div class="routines">${list}</div>`;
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

function stepCircles(s) {
  const n = s.items.length;
  const dots = s.items.map((it, k) => {
    const done = it.log.every(l => l.done), started = it.log.some(l => l.done);
    const linkNext = it.g && s.items[k + 1] && s.items[k + 1].g === it.g;
    return `<button class="step ${it.g ? 'ss' : ''} ${done ? 'done' : started ? 'part' : ''} ${k === s.slide ? 'cur' : ''} ${linkNext ? 'link' : ''}" data-a="goslide" data-i="${k}" aria-label="Exercise ${k + 1}${it.g ? ', superset' : ''}${done ? ', done' : ''}">${done ? CHECK : k + 1}</button>`;
  }).join('');
  return `<div class="steps" id="steps">${dots}<button class="step fin ${s.slide === n ? 'cur' : ''}" data-a="goslide" data-i="${n}" aria-label="Wrap up"><svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg></button></div>`;
}

function viewSession() {
  const s = S.current;
  if (!s) return viewHome();
  if (s.slide == null || s.slide > s.items.length) s.slide = 0;
  const done = s.items.reduce((a, it) => a + it.log.filter(l => l.done).length, 0), total = s.items.reduce((a, it) => a + it.log.length, 0);
  const slides = s.items.map((it, idx) => {
    const e = EX[it.ex], c = cfg(it.ex);
    const complete = it.log.every(l => l.done);
    const justComplete = complete && flash && flash.u === it.uid;
    const partner = it.g ? s.items.find(x => x.g === it.g && x.uid !== it.uid) : null;
    const gTag = it.g ? `<div class="sslabel"><svg viewBox="0 0 24 24"><path d="M9 15l6-6M10 6l1-1a4 4 0 016 6l-1 1M14 18l-1 1a4 4 0 01-6-6l1-1"/></svg>Superset with ${esc(EX[partner.ex].name)}</div>` : '';
    const nDone = it.log.filter(l => l.done).length;
    const slots = `<div class="slots" aria-label="${nDone} of ${it.log.length} sets done">${it.log.map((l, i) => `<b class="${l.done ? 'on' : ''} ${flash && flash.u === it.uid && flash.i === i ? 'pop' : ''}"></b>`).join('')}<span>${nDone}/${it.log.length} sets</span></div>`;
    const rows = it.log.map((l, i) => `
      <div class="setrow ${l.done ? 'done' : ''} ${flash && flash.u === it.uid && flash.i === i ? 'justdone' : ''}">
        <span class="sn">${i + 1}</span>
        <span class="prv">${l.tw ? fmtW(l.tw) + ' × ' : ''}${l.tr ?? '–'}</span>
        <span class="fld"><input type="number" inputmode="decimal" step="any" class="inp w" data-a="w" data-u="${it.uid}" data-i="${i}" value="${l.w ?? ''}" placeholder="–" aria-label="Set ${i + 1} weight in kg" ${l.done ? 'disabled' : ''}><span class="x">kg</span></span>
        <span class="fld"><input type="number" inputmode="numeric" class="inp r" data-a="r" data-u="${it.uid}" data-i="${i}" value="${l.r ?? ''}" placeholder="${l.tr ?? ''}" aria-label="Set ${i + 1} reps${l.tr != null ? ', target ' + l.tr : ''}" ${l.done ? 'disabled' : ''}><span class="x">reps</span></span>
        <button class="chk" data-a="done" data-u="${it.uid}" data-i="${i}" aria-label="${l.done ? 'Undo set' : 'Mark set done'}">${CHECK}</button>
      </div>`).join('');
    return `<section class="slide"><div class="card ex ${complete ? 'complete' : 'active'} ${justComplete ? 'justcomplete' : ''}">
      <div class="exnum">Exercise ${idx + 1} of ${s.items.length}</div>
      <div class="exhead">
        <button class="exname" data-a="detail" data-ex="${it.ex}">${esc(e.name)} <span class="info">ⓘ</span></button>
        <div class="exbtns">
          <button data-a="mv" data-u="${it.uid}" data-d="-1" aria-label="Move earlier">‹</button>
          <button data-a="mv" data-u="${it.uid}" data-d="1" aria-label="Move later">›</button>
          <button data-a="swap" data-u="${it.uid}" aria-label="Swap exercise">⇄</button>
        </div>
      </div>
      ${gTag}
      <div class="sub">${esc(muscleList(e.m))}. Rest ${Math.round(c.rest / 60 * 10) / 10} min.</div>
      ${loadHTML(it)}
      <div class="today"><div class="trow"><div class="target">${targetText(it)}</div>${it.up ? '<span class="upnote">Progress</span>' : ''}</div>
      ${it.note ? `<div class="note">${esc(it.note)}</div>` : ''}
      ${warmupText(it, idx, s)}</div>
      <div class="settable"><div class="sethead"><span>Set</span><span>Target</span><span>kg</span><span>Reps</span><span></span></div>${rows}</div>
      <div class="swipehint">${idx < s.items.length - 1 ? 'Swipe for the next exercise' : 'Swipe to wrap up'}</div>
    </div></section>`;
  }).join('');
  const wrap = `<section class="slide"><div class="card wrapup">
      <h2>Wrap up</h2>
      <div class="sub" style="margin:4px 0 14px">${s.started ? `${done} of ${total} sets logged. Add today's measurements if you took them, then finish.` : 'This is where you finish. Measurements are optional.'}</div>
      <div class="bodyrow"><label>Waist (cm)<input type="number" inputmode="decimal" step="any" class="inp" data-a="waist" value="${s.waist ?? ''}" placeholder="optional"></label>
      <label>Bodyweight (kg)<input type="number" inputmode="decimal" step="any" class="inp" data-a="bw" value="${s.bw ?? ''}" placeholder="optional"></label></div>
      ${s.started ? `<button class="btn primary wide" data-a="finish" style="margin-top:16px">Finish workout</button>
      <button class="btn wide ghost" data-a="discard">Discard workout</button>` : '<button class="btn primary wide" data-a="begin" style="margin-top:16px">Start workout</button>'}
    </div></section>`;
  const clock = s.started ? `<span id="clock">${fmtClock(Date.now() - s.start)}</span>` : '';
  return `<div class="sesshead"><div class="stop"><button class="back" data-a="back" aria-label="Back to workouts"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
      <div class="stitle"><span class="disc" style="--c:${HEX[DAYCOL[s.day]]};--s:14px" aria-hidden="true"></span><b>${DAYS[s.day]}</b>${clock}</div>
      <div class="sact"><button class="tbtn ${s.deload ? 'on' : ''}" data-a="deloadchip" aria-pressed="${s.deload}">Deload</button>${s.started ? '<button class="tbtn" data-a="finish">Finish</button>' : '<button class="tbtn go" data-a="begin">Start</button>'}</div></div>
    ${stepCircles(s)}
    <div class="stepinfo"><span>${s.slide < s.items.length ? `${s.slide + 1} of ${s.items.length}` : 'Wrap up'}</span><span>${done} of ${total} sets</span></div>
    ${s.started ? '' : '<div class="startnote">Look through the exercises, then tap Start.</div>'}</div>
    <div class="slider" id="slider">${slides}${wrap}</div>`;
}

// ---- slider behaviour ----
function setupSlider() {
  const sl = $('#slider'); if (!sl || !S.current) return;
  sl.scrollLeft = S.current.slide * sl.clientWidth;
  let t = null;
  sl.onscroll = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      const i = Math.round(sl.scrollLeft / sl.clientWidth);
      if (S.current && i !== S.current.slide) { S.current.slide = i; save(); updateSteps(); if (window.scrollY > 120) window.scrollTo({ top: 0, behavior: 'smooth' }); }
    }, 90);
  };
  updateSteps(true);
}
function updateSteps(instant) {
  const s = S.current; if (!s) return;
  document.querySelectorAll('#steps .step').forEach((b, k) => b.classList.toggle('cur', k === s.slide));
  const si = document.querySelector('.stepinfo span'); if (si) si.textContent = s.slide < s.items.length ? `${s.slide + 1} of ${s.items.length}` : 'Wrap up';
  const cur = document.querySelector('#steps .step.cur');
  if (cur) { const st = $('#steps'); st.scrollTo({ left: cur.offsetLeft - st.clientWidth / 2 + cur.offsetWidth / 2, behavior: instant ? 'auto' : 'smooth' }); }
}
function goSlide(i) {
  const sl = $('#slider'), s = S.current; if (!sl || !s) return;
  s.slide = Math.max(0, Math.min(s.items.length, i)); save();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  sl.scrollTo({ left: s.slide * sl.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  if (window.scrollY > 120) window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  updateSteps();
}
function nextAfterDone(s, it, i) {
  const idx = s.items.indexOf(it);
  if (it.g) {
    const grp = s.items.filter(x => x.g === it.g);
    const partner = grp.find(x => x.uid !== it.uid && x.log[i] && !x.log[i].done);
    if (partner) return s.items.indexOf(partner);
    const rem = grp.find(x => x.log.some(l => !l.done));
    if (rem) return s.items.indexOf(rem);
  } else if (it.log.some(l => !l.done)) return null;
  const after = s.items.findIndex((x, k) => k > idx && x.log.some(l => !l.done));
  if (after >= 0) return after;
  const any = s.items.findIndex(x => x.log.some(l => !l.done));
  return any >= 0 ? any : s.items.length;
}

function viewSummary() {
  const s = S.sessions.find(x => x.id === lastSummaryId) || S.sessions[S.sessions.length - 1];
  if (!s) return viewHome();
  const st = sessionStats(s), sc = sessionScore(s);
  const dur = (s.end || s.start) - s.start;
  const prsN = (s.prs || []).length;
  const R = 52, C = 2 * Math.PI * R;
  const prs = (s.prs || []).map(p => `<div class="pr"><span class="medal">PR</span><div><b>${esc(EX[p.ex].name)}</b><div class="sub">${p.kind}: ${p.val}</div></div></div>`).join('');
  const list = s.items.map(it => `<div class="sline"><span>${esc(EX[it.ex].name)}</span><span>${it.log.map(l => `${fmtW(l.w)}×${l.r}`).join(', ')}</span></div>`).join('');
  const pct = (x) => Math.round(x * 100) + '%';
  const vol = sc.volChange == null ? 'First time logging this workout' : `${sc.volChange >= 0 ? '+' : ''}${Math.round(sc.volChange * 100)}% vs last ${DAYS[s.day]}`;
  return `<div class="hero-done">
      <div class="score" style="--c:${C}">
        <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="${R}" class="strk"/><circle cx="60" cy="60" r="${R}" class="sarc" stroke-dasharray="${C}" style="--off:${C * (1 - sc.score / 100)}"/></svg>
        <div class="sval"><b class="num" data-count="${sc.score}">${sc.score}</b><small>score</small></div>
      </div>
      <h1>${sc.label}</h1><div class="sub">${DAYS[s.day]}, ${fmtDate(s.start, { weekday: 'short', day: 'numeric', month: 'short' })}${s.deload ? ' (deload)' : ''}</div></div>
    <div class="stats"><div><b>${fmtClock(dur)}</b><span>time</span></div><div><b>${prsN}</b><span>PR${prsN === 1 ? '' : 's'} broken</span></div><div><b>${st.sets}</b><span>sets</span></div></div>
    <div class="card"><h3>How today went</h3>
      <div class="eff"><span>Sets completed</span><div class="mtrack"><div class="mfill ${sc.completion >= .95 ? 'ok' : 'low'}" style="width:${pct(sc.completion)}"></div></div><b class="num">${sc.done}/${sc.planned}</b></div>
      <div class="eff"><span>Rep targets hit</span><div class="mtrack"><div class="mfill ${sc.hit >= .8 ? 'ok' : 'low'}" style="width:${pct(sc.hit)}"></div></div><b class="num">${pct(sc.hit)}</b></div>
      <div class="sub" style="margin-top:8px">Volume: ${vol}. Total ${Math.round(st.volume).toLocaleString()} kg.</div>
      <div class="sub" style="margin-top:6px">The score weighs targets hit most, then sets completed, then volume compared with last time.</div>
    </div>
    ${prs ? `<div class="card"><h3>New personal records</h3>${prs}</div>` : ''}
    <div class="card"><h3>Sets per muscle this workout</h3><div class="sub">Main target counts 1 set, helper muscles count ½.</div>${muscleBars(st.muscles, 8, null, true)}</div>
    <div class="card"><h3>What you did</h3>${list}</div>
    <button class="btn primary wide" data-a="gohome">Done</button>`;
}

function viewProgress() {
  let body = '';
  if (ui.prog === 'week') body = viewWeek();
  else if (ui.prog === 'ex') {
    const used = Object.keys(EX).filter(id => exHistory(id).length).sort((a, b) => EX[a].name.localeCompare(EX[b].name));
    if (!used.length) body = `<div class="empty">No workouts logged yet.</div>`;
    else {
      if (!used.includes(ui.progEx)) ui.progEx = used[0];
      const pts = rangeFilter(exSeries(ui.progEx, ui.metric), ui.range);
      const h = exHistory(ui.progEx).slice(-8).reverse();
      body = `<select class="inp sel" data-a="progEx">${used.map(id => `<option value="${id}" ${id === ui.progEx ? 'selected' : ''}>${esc(EX[id].name)}</option>`).join('')}</select>
        ${segCtl('metric', [['e1rm', 'Est. 1RM'], ['top', 'Top weight'], ['vol', 'Volume']], ui.metric)}
        ${segCtl('range', [['3m', '3 months'], ['6m', '6 months'], ['all', 'All time']], ui.range)}
        <div class="card">${lineChart([{ pts, color: getComputedStyle(document.documentElement).getPropertyValue('--day').trim() || '#E2483D' }])}<div class="sub">${ui.metric === 'e1rm' ? 'Estimated one-rep max from your best set. It goes up when you get stronger, whatever the rep count.' : ui.metric === 'top' ? 'Heaviest weight you used each session.' : 'Total kg lifted (weight × reps, all sets).'}</div></div>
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
  return `<header><h1>Progress</h1></header>${segCtl('prog', [['week', 'Week'], ['ex', 'Exercises'], ['body', 'Body'], ['mus', 'Muscles']], ui.prog)}${body}`;
}

function viewPlan() {
  const d = ui.planDay, ed = !!ui.planEdit;
  const items = S.plan[d].map((p, i) => `<div class="prow2">
      <div class="ptop"><button class="exname" data-a="detail" data-ex="${p.ex}">${esc(EX[p.ex].name)}</button><span class="pinfo">${p.sets} × ${cfg(p.ex).repMin}–${cfg(p.ex).repMax}</span></div>
      ${p.g ? `<span class="pill ss">Superset ${p.g}</span>` : ''}
      ${ed ? `<div class="pctl">
        <span class="sets"><button data-a="psets" data-i="${i}" data-d="-1" aria-label="One set fewer">−</button> ${p.sets} sets <button data-a="psets" data-i="${i}" data-d="1" aria-label="One set more">+</button></span>
        <button data-a="pmv" data-i="${i}" data-d="-1" aria-label="Move up">↑</button><button data-a="pmv" data-i="${i}" data-d="1" aria-label="Move down">↓</button>
        <button data-a="pswap" data-i="${i}">Swap</button>
      </div>` : ''}</div>`).join('');
  return `<header><h1>My plan</h1><div class="sub">Changes apply to every future workout.</div></header>
    ${segCtl('planDay', Object.entries(DAYS).map(([k, v]) => [k, `<i style="background:${HEX[DAYCOL[k]]}"></i>${v}`]), d)}
    <div class="planbar"><span class="sub">${S.plan[d].length} exercises</span><button class="tbtn ${ed ? 'go' : ''}" data-a="planedit">${ed ? 'Done' : 'Edit'}</button></div>
    <div class="plist">${items}</div>
    ${ed ? '<button class="btn wide ghost" data-a="resetplan">Reset this day to the default plan</button>' : ''}`;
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
    ${targetsCard()}
    <div class="card"><h3>About</h3><div class="sub">Recomp X. Your data stays on this phone, plus Google Sheets if you connect it. Progression: add a rep to one set each session until every set hits the top of the range, then add weight and drop back to the bottom.</div></div>`;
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
      ${d.tip ? `<p class="tip">${esc(d.tip)}</p>` : ''}
    </div>
    <div class="card"><h3>My photo</h3>
      ${photo ? `<img class="myphoto" src="${photo}" alt="My photo of ${esc(e.name)}">` : '<div class="sub">Take a photo of the machine at your gym or your setup.</div>'}
      <label class="btn">${photo ? 'Replace photo' : 'Add photo'}<input type="file" accept="image/*" capture="environment" data-a="photo" data-ex="${exId}" hidden></label>
      ${photo ? `<button class="btn ghost" data-a="delphoto" data-ex="${exId}">Remove</button>` : ''}
    </div>
    ${LOADED.has(exId) ? `<div class="card"><h3>Bar weight</h3><label class="barrow"><input type="number" inputmode="decimal" step="any" class="inp" data-a="barkg" data-ex="${exId}" value="${c.bar}" aria-label="Bar weight in kg"> kg</label><div class="sub">Used to work out which plates to load.</div></div>` : ''}
    <div class="card"><h3>Machine notes</h3><textarea class="inp full" rows="2" data-a="notes" data-ex="${exId}" placeholder="e.g. seat 4, pad at notch 3">${esc(c.notes)}</textarea></div>
    <div class="card"><h3>Progress</h3>
      ${segCtl('detailMetric', [['e1rm', 'Est. 1RM'], ['top', 'Top weight'], ['vol', 'Volume']], ui.detailMetric)}
      ${segCtl('detailRange', [['3m', '3 months'], ['6m', '6 months'], ['all', 'All time']], ui.detailRange)}
      ${lineChart([{ pts, color: getComputedStyle(document.documentElement).getPropertyValue('--day').trim() || '#E2483D' }])}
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
  const json = JSON.stringify({ app: 'gymlog', version: 1, exportedAt: new Date().toISOString(), state: S, photos });
  const fname = `recompx-backup-${new Date().toISOString().slice(0, 10)}.json`;
  if (Bridge) {
    try { await Bridge.saveBackup({ name: fname, data: json }); } catch (e) { toast('Could not save backup: ' + (e.message || e)); return; }
    S.settings.lastExport = Date.now(); await save();
    toast('Backup saved to Downloads. Copy it to Google Drive to be safe.');
    render(); return;
  }
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  S.settings.lastExport = Date.now(); await save();
  toast('Backup saved to Downloads. Copy it to Google Drive to be safe.');
  render();
}
async function importData(file) {
  try {
    const j = JSON.parse(await file.text());
    if (j.app !== 'gymlog' || !j.state) throw new Error('Not a Recomp X backup');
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
  if (nav) { go(nav.dataset.go === 'home' && S.current && S.current.started ? 'session' : nav.dataset.go); return; }
  if (!b) { if (ev.target.id === 'modal') closeModal(); return; }
  const a = b.dataset.a;
  const s = S.current;
  switch (a) {
    case 'start':
      if (S.current && S.current.started) { if (S.current.day === b.dataset.day) return go('session'); if (!confirm(`You have ${DAYS[S.current.day]} in progress. Discard it and open ${DAYS[b.dataset.day]}?`)) return; stopTimer(); }
      startSession(b.dataset.day); break;
    case 'resume': requestWake(); go('session'); break;
    case 'openday': ui.openDay = ui.openDay === b.dataset.day ? null : b.dataset.day; render(); break;
    case 'planedit': ui.planEdit = !ui.planEdit; render(); break;
    case 'gohome': go('home'); break;
    case 'done': {
      const it = findItem(b.dataset.u), i = +b.dataset.i, l = it.log[i];
      if (l.done) { l.done = false; save(); render(); return; }
      if (!(l.w > 0) || !(l.r > 0)) { toast('Enter weight and reps first'); return; }
      if (!s.started) beginWorkout();
      l.done = true; save(); flash = { u: it.uid, i };
      try { navigator.vibrate && navigator.vibrate(30); } catch (e) { }
      const partners = it.g ? s.items.filter(x => x.g === it.g && x.uid !== it.uid && x.log[i] && !x.log[i].done) : [];
      if (partners.length) { stopTimer(); }
      else {
        const grp = it.g ? s.items.filter(x => x.g === it.g) : [it];
        const rest = Math.max(...grp.map(x => cfg(x.ex).rest));
        const allDone = s.items.every(x => x.log.every(z => z.done));
        if (!allDone) startTimer(rest);
      }
      render();
      { const tgt = nextAfterDone(s, it, i); if (tgt != null && tgt !== s.slide) setTimeout(() => { if (current === 'session') goSlide(tgt); }, 650); }
      break;
    }
    case 'mv': {
      const i = s.items.findIndex(x => x.uid === b.dataset.u), j = i + +b.dataset.d;
      if (j < 0 || j >= s.items.length) return;
      [s.items[i], s.items[j]] = [s.items[j], s.items[i]]; s.slide = j; save(); render(); break;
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
    case 'goslide': goSlide(+b.dataset.i); break;
    case 'begin': beginWorkout(); render(); { const st = $('.clockrow'); st && st.classList.add('go'); } break;
    case 'back': go('home'); break;
    case 'deloadchip': { s.deload = !s.deload; s.items = s.items.map(it => rebuildItem(it, s.deload)); save(); render(); toast(s.deload ? 'Deload on: half the sets, progression unaffected' : 'Deload off'); break; }
    case 'close': closeModal(); render(); break;
    case 'finish': confirmFinish(); break;
    case 'keepgoing': { closeModal(); const k = S.current.items.findIndex(x => x.log.some(l => !l.done)); go('session'); if (k >= 0) setTimeout(() => goSlide(k), 60); break; }
    case 'scrap': scrapSession(); break;
    case 'savefinish': closeModal(); finishSession(); break;
    case 'discard': { const m = $('#modal'); m.innerHTML = `<div class="dialog danger"><div class="dicon">!</div><h2>Scrap this workout?</h2><p class="sub">Everything you logged today is deleted. Nothing is saved or uploaded.</p><button class="btn wide scrapbtn" data-a="scrap">Scrap workout</button><button class="btn wide ghost" data-a="close">Cancel</button></div>`; m.hidden = false; document.body.classList.add('modal-open'); break; }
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
    if (a === 'w') refreshLoad(it.uid);
    save();
  } else if (a === 'waist' || a === 'bw') { s[a] = t.value === '' ? null : +t.value; save(); }
  else if (a === 'notes') setCfg(t.dataset.ex, { notes: t.value });
  else if (a === 'barkg') { const v = parseFloat(t.value); if (v >= 0) setCfg(t.dataset.ex, { bar: v }); }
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
setInterval(() => { if (S?.current?.started) { const t = fmtClock(Date.now() - S.current.start); const a = $('#clock'), h = $('#homeclock'); if (a) a.textContent = t; if (h) h.textContent = t; } }, 1000);

window.addEventListener('resize', () => { if (current === 'session') { const sl = $('#slider'); if (sl && S.current) sl.scrollLeft = S.current.slide * sl.clientWidth; } });

// ---------- Boot ----------
(async function boot() {
  await DB.open();
  S = (await DB.get('state')) || freshState();
  S.settings = Object.assign({ sheetUrl: '', lastExport: null, lastSync: null }, S.settings);
  for (const d of Object.keys(DEFAULT_PLAN)) if (!S.plan[d]) S.plan[d] = JSON.parse(JSON.stringify(DEFAULT_PLAN[d]));
  ensureLife();
  await save();
  await loadReviews();
  try { navigator.storage?.persist?.(); } catch (e) { }
  if (NATIVE) document.documentElement.classList.add('native');
  if (!NATIVE && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
    navigator.serviceWorker.addEventListener('message', async (m) => { if (m.data === 'synced') { S.settings.lastSync = Date.now(); await save(); if (current === 'settings') render(); } if (m.data === 'review') { await loadReviews(); if (current === 'home' || current === 'progress') render(); } });
  }
  if (S.current && S.current.started == null) S.current.started = !!S.current.start;
  if (S.current && !S.current.started) S.current = null;
  { let n = 0; const chk = setInterval(() => { const on = !!document.getElementById('nl-badge-frame'); document.body.classList.toggle('has-badge', on); if (on || ++n > 20) clearInterval(chk); }, 500); }
  go(S.current ? 'session' : 'home');
  if (S.current) requestWake();
  flushQueue();
  fetchReviews();
  window.addEventListener('online', fetchReviews);
  if (NATIVE) { pushWidget(); checkLaunch(); checkUpdate(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { checkLaunch(); flushQueue(); fetchReviews(); } }); }
  setInterval(async () => { if (current === 'settings') { const q = (await DB.get('syncQueue')) || []; const el = $('#qcount'); const dq = Object.keys((await DB.get('dayQueue')) || {}).length; if (el) el.textContent = q.length || dq ? `${q.length} workout${q.length === 1 ? '' : 's'} and ${dq} day${dq === 1 ? '' : 's'} of food waiting to sync` : 'all synced'; } }, 1000);
})();
