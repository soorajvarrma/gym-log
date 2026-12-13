// Home-screen widget: draws a 2x2 dashboard (body, protein, strength, muscles) as PNG images
// and hands them to the native Android widget. Does nothing in the browser.
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const Bridge = NATIVE && window.Capacitor.registerPlugin ? window.Capacitor.registerPlugin('WidgetBridge') : null;

const WC = {
  bg: '#191B1E', panel: '#23262A', line: 'rgba(255,255,255,0.07)', grid: 'rgba(255,255,255,0.06)',
  text: '#ECEAE4', sub: '#8C919B', dim: '#5C616B',
  weight: '#E0A75E', waist: '#4FBFA8', green: '#4FBF8A', amber: '#D9A441', red: '#D9695C', band: 'rgba(79,191,138,0.14)',
  lifts: ['#8FA8FF', '#E0A75E', '#4FBF8A', '#D97A8C'],
};
const W_LIFTS = ['bench_bb', 'squat_bb', 'rdl_bb', 'db_shoulder_press'];
const W_SHORT = { chest: 'Chest', back: 'Back', frontdelt: 'Front delt', sidedelt: 'Side delt', reardelt: 'Rear delt', biceps: 'Biceps', triceps: 'Triceps', quads: 'Quads', hams: 'Hams', glutes: 'Glutes', calves: 'Calves' };

function wRound(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function wFont(px, weight) { return `${weight || 500} ${px}px Barlow, system-ui, sans-serif`; }
function wNum(px) { return `700 ${px}px "Barlow Condensed", Barlow, sans-serif`; }

function wPanel(ctx, x, y, w, h, title, value, unit) {
  ctx.fillStyle = WC.panel; wRound(ctx, x, y, w, h, 28); ctx.fill();
  ctx.strokeStyle = WC.line; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = WC.sub; ctx.font = wFont(26, 500); ctx.textBaseline = 'alphabetic';
  ctx.fillText(title.toUpperCase(), x + 30, y + 52);
  if (value != null) {
    ctx.textAlign = 'right'; ctx.fillStyle = WC.text; ctx.font = wNum(44);
    const uw = unit ? (ctx.font = wFont(24, 500), ctx.measureText(' ' + unit).width) : 0;
    ctx.font = wNum(44); ctx.fillText(value, x + w - 30 - uw, y + 56);
    if (unit) { ctx.font = wFont(24, 500); ctx.fillStyle = WC.sub; ctx.fillText(' ' + unit, x + w - 30, y + 56); }
    ctx.textAlign = 'left';
  }
  return { x: x + 30, y: y + 84, w: w - 60, h: h - 114 };
}
function wEmpty(ctx, a, msg) {
  ctx.fillStyle = WC.dim; ctx.font = wFont(26, 500); ctx.textAlign = 'center';
  ctx.fillText(msg, a.x + a.w / 2, a.y + a.h / 2); ctx.textAlign = 'left';
}
// Line chart for several series sharing an x range; each series gets its own y scale when `own` is set.
function wLines(ctx, a, series, own) {
  const all = series.flatMap(s => s.pts);
  if (all.length < 1) return false;
  const t0 = Math.min(...all.map(p => p.t)), t1 = Math.max(...all.map(p => p.t));
  const xs = t => t1 === t0 ? a.x + a.w / 2 : a.x + (t - t0) / (t1 - t0) * a.w;
  ctx.strokeStyle = WC.grid; ctx.lineWidth = 2;
  for (let i = 0; i <= 3; i++) { const gy = a.y + a.h * i / 3; ctx.beginPath(); ctx.moveTo(a.x, gy); ctx.lineTo(a.x + a.w, gy); ctx.stroke(); }
  let gmin = Math.min(...all.map(p => p.y)), gmax = Math.max(...all.map(p => p.y));
  series.forEach(s => {
    if (!s.pts.length) return;
    let lo = own ? Math.min(...s.pts.map(p => p.y)) : gmin, hi = own ? Math.max(...s.pts.map(p => p.y)) : gmax;
    if (hi - lo < 1) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.15; lo -= pad; hi += pad;
    const ys = v => a.y + a.h - (v - lo) / (hi - lo) * a.h;
    ctx.strokeStyle = s.color; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); s.pts.forEach((p, i) => { const X = xs(p.t), Y = ys(p.y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke();
    s.pts.forEach((p, i) => {
      const X = xs(p.t), Y = ys(p.y), last = i === s.pts.length - 1;
      ctx.fillStyle = last ? s.color : WC.panel; ctx.strokeStyle = s.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(X, Y, last ? 9 : 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
  });
  return true;
}
function wLegend(ctx, x, y, items, maxW) {
  ctx.font = wFont(24, 500); let cx = x, cy = y;
  items.forEach(([label, color]) => {
    const w = ctx.measureText(label).width + 40;
    if (cx + w > x + maxW) { cx = x; cy += 34; }
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx + 8, cy - 8, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = WC.sub; ctx.fillText(label, cx + 24, cy); cx += w;
  });
  return cy - y + 34;
}

function wBody(ctx, x, y, w, h) {
  const since = Date.now() - 84 * DAY;
  const pts = k => S.sessions.filter(s => s[k] > 0 && s.start >= since).map(s => ({ t: s.start, y: +s[k] }));
  const bw = pts('bw'), waist = pts('waist');
  const lastBw = bw.length ? bw[bw.length - 1].y : null;
  const a = wPanel(ctx, x, y, w, h, 'Body', lastBw != null ? String(+lastBw.toFixed(1)) : null, lastBw != null ? 'kg' : '');
  const lh = wLegend(ctx, a.x, a.y + 4, [['Weight', WC.weight], ['Waist' + (waist.length ? ` ${+waist[waist.length - 1].y.toFixed(1)} cm` : ''), WC.waist]], a.w);
  const c = { x: a.x + 8, y: a.y + lh + 10, w: a.w - 16, h: a.h - lh - 14 };
  if (!wLines(ctx, c, [{ pts: bw, color: WC.weight }, { pts: waist, color: WC.waist }], true)) wEmpty(ctx, c, 'Log weight or waist in a workout');
}
function wProtein(ctx, x, y, w, h) {
  const ws = weekStart(Date.now()), target = (S.targets && S.targets.p) || 150;
  const days = []; for (let i = 0; i < 7; i++) { const t = ws + i * DAY + 3600000; days.push({ t, key: dkey(t), p: dayTotals(dkey(t)).p }); }
  const today = dkey(Date.now()), tp = days.find(d => d.key === today);
  const a = wPanel(ctx, x, y, w, h, 'Protein', tp ? String(Math.round(tp.p)) : '0', `/ ${target} g`);
  const top = Math.max(target * 1.25, ...days.map(d => d.p));
  const lab = 34, ch = a.h - lab, bw = a.w / 7;
  const ty = a.y + ch - target / top * ch;
  days.forEach((d, i) => {
    const bh = d.p / top * ch, bx = a.x + i * bw + bw * 0.2, isToday = d.key === today;
    ctx.fillStyle = WC.grid; wRound(ctx, bx, a.y, bw * 0.6, ch, 10); ctx.fill();
    if (bh > 0) { ctx.fillStyle = d.p >= target ? WC.green : isToday ? WC.text : '#5C616B'; wRound(ctx, bx, a.y + ch - bh, bw * 0.6, Math.max(bh, 12), 10); ctx.fill(); }
    ctx.fillStyle = isToday ? WC.text : WC.sub; ctx.font = wFont(24, isToday ? 600 : 500); ctx.textAlign = 'center';
    ctx.fillText('SMTWTFS'[i], a.x + i * bw + bw / 2, a.y + a.h - 2); ctx.textAlign = 'left';
  });
  ctx.strokeStyle = WC.amber; ctx.lineWidth = 3; ctx.setLineDash([12, 10]);
  ctx.beginPath(); ctx.moveTo(a.x, ty); ctx.lineTo(a.x + a.w, ty); ctx.stroke(); ctx.setLineDash([]);
}
function wStrength(ctx, x, y, w, h) {
  const used = Object.keys(EX).filter(id => exHistory(id).length);
  let lifts = W_LIFTS.filter(id => used.includes(id));
  if (lifts.length < 4) lifts = lifts.concat(used.filter(id => !lifts.includes(id) && ['heavy', 'compound'].includes(EX[id].cat)).sort((p, q) => exHistory(q).length - exHistory(p).length)).slice(0, 4);
  const a = wPanel(ctx, x, y, w, h, 'Strength · est. 1RM', null);
  if (!lifts.length) { wEmpty(ctx, a, 'Finish a workout to start'); return; }
  const series = lifts.map((id, i) => ({ id, color: WC.lifts[i], pts: exSeries(id, 'e1rm').filter(p => p.t >= Date.now() - 84 * DAY) }));
  const short = id => EX[id].name.replace(/\s*\(.*\)/, '').replace('Barbell ', '').replace('Dumbbell ', 'DB ').replace('Romanian deadlift', 'RDL').replace(/^./, c => c.toUpperCase());
  const lh = wLegend(ctx, a.x, a.y + 4, series.map(s => [`${short(s.id)} ${s.pts.length ? Math.round(s.pts[s.pts.length - 1].y) : ''}`, s.color]), a.w);
  const c = { x: a.x + 8, y: a.y + lh + 10, w: a.w - 16, h: a.h - lh - 14 };
  wLines(ctx, c, series, true);
}
function wMuscles(ctx, x, y, w, h) {
  const ws = weekStart(Date.now()), m = {};
  S.sessions.filter(s => s.start >= ws).forEach(s => { for (const [k, v] of Object.entries(sessionStats(s).muscles)) m[k] = (m[k] || 0) + v; });
  const total = Object.values(m).reduce((p, q) => p + q, 0);
  const a = wPanel(ctx, x, y, w, h, 'Sets this week', String(Math.round(total)), 'sets');
  const keys = Object.keys(W_SHORT).filter(k => MUSCLES[k]);
  const rh = a.h / keys.length, lw = 130, nw = 50, bx = a.x + lw, bwid = a.w - lw - nw, max = 24;
  keys.forEach((k, i) => {
    const v = m[k] || 0, cy = a.y + i * rh + rh / 2;
    ctx.fillStyle = WC.sub; ctx.font = wFont(22, 500); ctx.textBaseline = 'middle'; ctx.fillText(W_SHORT[k], a.x, cy);
    ctx.fillStyle = WC.grid; wRound(ctx, bx, cy - 6, bwid, 12, 6); ctx.fill();
    ctx.fillStyle = WC.band; ctx.fillRect(bx + 10 / max * bwid, cy - 9, 10 / max * bwid, 18);
    if (v > 0) { ctx.fillStyle = v < 10 ? WC.amber : v > 20 ? WC.red : WC.green; wRound(ctx, bx, cy - 6, Math.max(12, Math.min(1, v / max) * bwid), 12, 6); ctx.fill(); }
    ctx.fillStyle = v ? WC.text : WC.dim; ctx.font = wNum(24); ctx.textAlign = 'right'; ctx.fillText(String(+v.toFixed(1)), a.x + a.w, cy); ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  });
}

function drawWidget(mode) {
  const full = mode !== 'compact';
  const W = 1080, H = full ? 1080 : 520, g = 16;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = WC.bg; wRound(ctx, 0, 0, W, H, 44); ctx.fill();
  const pw = (W - g * 3) / 2;
  if (full) {
    const ph = (H - g * 3) / 2;
    wBody(ctx, g, g, pw, ph); wProtein(ctx, g * 2 + pw, g, pw, ph);
    wStrength(ctx, g, g * 2 + ph, pw, ph); wMuscles(ctx, g * 2 + pw, g * 2 + ph, pw, ph);
  } else {
    const ph = H - g * 2;
    wBody(ctx, g, g, pw, ph); wProtein(ctx, g * 2 + pw, g, pw, ph);
  }
  return cv;
}

let widgetTimer = null;
function scheduleWidget() {
  if (!Bridge) return;
  clearTimeout(widgetTimer);
  widgetTimer = setTimeout(pushWidget, 1500);
}
async function pushWidget() {
  if (!Bridge || !S) return;
  try {
    try { await Promise.all([document.fonts.load(wFont(26, 500)), document.fonts.load(wFont(26, 600)), document.fonts.load(wNum(44))]); } catch (e) { }
    const full = drawWidget('full').toDataURL('image/png').split(',')[1];
    const compact = drawWidget('compact').toDataURL('image/png').split(',')[1];
    await Bridge.update({ full, compact });
  } catch (e) { console.log('[widget] update failed', e && e.message); }
}

async function checkLaunch() {
  if (!Bridge) return;
  try { const r = await Bridge.getLaunch(); if (r && r.target === 'progress') { ui.prog = 'week'; go('progress'); } } catch (e) { }
}
async function checkUpdate() {
  if (!NATIVE || !navigator.onLine || !window.APP_BUILD) return;
  try {
    const r = await fetch('https://api.github.com/repos/soorajvarrma/gym-log/releases/latest', { cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    const n = parseInt(String(j.tag_name || '').replace(/\D/g, ''), 10);
    const apk = (j.assets || []).find(x => /\.apk$/.test(x.name));
    if (n > window.APP_BUILD && apk) { window.UPDATE_URL = apk.browser_download_url; if (current === 'home') render(); }
  } catch (e) { }
}


// ---------- Intro animation (fresh launch only) ----------
(function intro() {
  const el = document.getElementById('intro');
  if (!el) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { el.remove(); return; }
  document.body.classList.add('intro-on');
  let gone = false;
  const finish = () => {
    if (gone) return; gone = true;
    el.classList.add('out');
    document.body.classList.add('intro-done');
    document.body.classList.remove('intro-on');
    setTimeout(() => { el.remove(); document.body.classList.remove('intro-done'); }, 500);
  };
  el.addEventListener('click', finish);
  setTimeout(finish, 1300);
})();
