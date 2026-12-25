/* Venue designer. All measurements are in centimetres; the panels show metres.
   There is one plan, kept in the private guest sheet. Each device holds a working copy of it and
   sends and fetches changes all the time. Guest names never live in this repository. */
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const m = cm => +(cm / 100).toFixed(2);
const DEG = Math.PI / 180;
const turn = (x, y, a) => { const c = Math.cos(a * DEG), s = Math.sin(a * DEG); return [x * c - y * s, x * s + y * c]; };
const PER_GUEST = 60; // table edge each guest needs, in cm

const AREAS = {
  dance: ['Dance floor', 500, 500, '#f6e3c8'], dj: ['DJ', 200, 100, '#d9d3ea'], band: ['Band', 400, 250, '#d9d3ea'],
  bar: ['Bar', 300, 90, '#cfe0d6'], buffet: ['Buffet', 300, 90, '#cfe0d6'], cake: ['Cake', 90, 90, '#f7d9de', 'round'],
  gifts: ['Gifts', 150, 75, '#f7d9de'], painter: ['Live painter', 200, 200, '#cddfec'], photo: ['Photo booth', 250, 200, '#cddfec'],
  lounge: ['Lounge', 300, 250, '#cfe0d6'], custom: ['New area', 200, 200, '#ece4df']
};
const FITTINGS = { wall: ['Wall', 300, 14], door: ['Door', 160, 20], window: ['Window', 200, 20], pillar: ['Pillar', 40, 40] };
const COLOURS = ['#f6e3c8', '#d9d3ea', '#cfe0d6', '#f7d9de', '#cddfec', '#ece4df', '#ffffff'];
const COUPLE = [{ id: 'micaela', name: 'Micaela', diet: '', src: 'couple' }, { id: 'ryan', name: 'Ryan', diet: '', src: 'couple' }];

/* ---------- State ---------- */
const box = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
const blank = () => ({ v: 1, room: box(2000, 1200), items: [], guests: COUPLE.map(g => ({ ...g })) });

const num = (v, lo, hi, d) => Number.isFinite(+v) && v !== null ? clamp(+v, lo, hi) : d;
/* Backups and the sheet are outside data: keep only what the planner understands. */
function clean(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.room) || !Array.isArray(d.items)) return null;
  const room = d.room.filter(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)).map(p => p.map(v => clamp(v, -20000, 20000)));
  if (room.length < 3) return null;
  const guests = [], ids = new Set();
  for (const g of Array.isArray(d.guests) ? d.guests : []) {
    const id = String(g?.id ?? '').slice(0, 120), name = String(g?.name ?? '').slice(0, 120);
    if (!id || !name || ids.has(id)) continue;
    ids.add(id); guests.push({ id, name, diet: String(g.diet ?? '').slice(0, 200), src: ['sheet', 'couple'].includes(g.src) ? g.src : 'manual' });
  }
  const sat = new Set(), seen = new Set();
  const items = d.items.slice(0, 500).filter(i => i && ['table', 'area', 'wall', 'door', 'window', 'pillar'].includes(i.kind)).map(i => {
    let id = String(i.id ?? '').replace(/\W/g, ''); if (!id || seen.has(id)) id = uid(); seen.add(id);
    const o = { id, kind: i.kind, name: String(i.name ?? '').slice(0, 60), x: num(i.x, -20000, 20000, 0), y: num(i.y, -20000, 20000, 0), w: num(i.w, 5, 10000, 100), h: num(i.h, 5, 10000, 100), rot: num(i.rot, -3600, 3600, 0) };
    if (i.kind === 'table') {
      o.shape = ['round', 'square', 'rect'].includes(i.shape) ? i.shape : 'round';
      o.sides = ['all', 'long', 'one'].includes(i.sides) ? i.sides : 'all';
      o.n = Math.round(num(i.n, 0, 40, 8)); o.seats = Array(o.n).fill(null);
      (Array.isArray(i.seats) ? i.seats : []).slice(0, o.n).forEach((g, k) => { if (ids.has(g) && !sat.has(g)) { sat.add(g); o.seats[k] = g; } });
    } else { o.shape = i.shape === 'round' ? 'round' : 'rect'; o.colour = /^#[0-9a-f]{6}$/i.test(i.colour) ? i.colour : '#ece4df'; }
    return o;
  });
  return { v: 1, room, items, guests };
}

/* Three-way merge: what changed between base and mine is applied to theirs. It works on single fields and
   single chairs, so two people can edit the same table. Used for syncing and for undo. */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function merge(base, mine, theirs) {
  [base, mine, theirs] = [base, mine, theirs].map(clean);
  const pick = (b, m, t) => same(b, m) ? t : m, ids = l => new Map(l.map(o => [o.id, o]));
  const join = (key, one) => {
    const B = ids(base[key]), M = ids(mine[key]), T = ids(theirs[key]), out = [];
    for (const t of theirs[key]) { const b = B.get(t.id), m = M.get(t.id); if (m) out.push(one(b || {}, m, t)); else if (!b) out.push(t); }
    return [...out, ...mine[key].filter(m => !T.has(m.id) && !B.has(m.id))];
  };
  const fields = (b, m, t) => Object.fromEntries(Object.keys(t).map(k => [k, pick(b[k], m[k], t[k])]));
  const items = join('items', (b, m, t) => {
    const o = fields(b, m, t); if (t.kind !== 'table') return o;
    if (b.n === m.n && m.n === t.n) o.seats = t.seats.map((g, i) => pick(b.seats[i], m.seats[i], g));
    else { const from = b.n === m.n && same(b.seats, m.seats) ? t : m; o.n = from.n; o.seats = [...from.seats]; }
    return o;
  });
  const places = d => new Map(d.items.flatMap(i => (i.seats || []).map((g, k) => [g, `${i.id}/${k}`])).filter(p => p[0]));
  const was = places(base), now = places(mine); // a guest moved here sits only where they were moved to
  for (const i of items) if (i.seats) i.seats = i.seats.map((g, k) => g && now.has(g) && was.get(g) !== now.get(g) && now.get(g) !== `${i.id}/${k}` ? null : g);
  return clean({ room: pick(base.room, mine.room, theirs.room), items, guests: join('guests', fields) });
}

let doc = clean(readStore(STORE)) || blank();
let link = readLink(); // {url, key, rev, dirty}. Without its key there is no plan to work on, see gate()
const past = [], future = [];
let sel = new Set(), held = null, tool = null, roomMode = false, roomSel = null, filter = 'open', guides = [];
const view = { x: 0, y: 0, s: .5 };
const svg = $('#svg');
const byId = id => doc.items.find(i => i.id === id);
const tables = () => doc.items.filter(i => i.kind === 'table');
const guest = id => doc.guests.find(g => g.id === id);
const whereIs = id => { for (const t of tables()) { const i = t.seats.indexOf(id); if (i >= 0) return { t, i }; } return null; };

let saveFailed = false;
function save() {
  const ok = writeStore(STORE, doc);
  if (!ok && !saveFailed) toast('This browser is not saving. Download a backup from the File menu before you close the page.');
  saveFailed = !ok;
  if (link) { link.dirty = true; writeStore(LINK, link); queueSync(); }
}
function record(before) {
  if (before === JSON.stringify(doc)) return;
  past.push([before, JSON.stringify(doc)]); if (past.length > 100) past.shift(); future.length = 0; save();
}
function change(fn) { const b = JSON.stringify(doc), room = JSON.stringify(doc.room), hung = openings(); fn(); if (JSON.stringify(doc.room) !== room) rehang(hung); record(b); render(); }
function step(from, to) { // undoes only this device's own change, and leaves everyone else's in place
  if (!from.length) return;
  const e = from.pop(), [a, b] = (from === past ? e : [...e].reverse()).map(d => JSON.parse(d)); $('#toast').hidden = true;
  doc = merge(b, a, doc); to.push(e); settle(); save(); render();
}
function settle() { sel = new Set([...sel].filter(byId)); if (held && !guest(held)) held = null; roomSel = null; }

/* ---------- Tables and chairs ---------- */
function sideCounts(t) { // chairs on the top, right, bottom and left
  const n = t.n, { w, h } = t;
  if (t.sides === 'one') return [n, 0, 0, 0];
  if (t.sides === 'long') return [Math.ceil(n / 2), 0, Math.floor(n / 2), 0];
  let best = null;
  for (let ends = 0; ends <= n; ends++) {
    const a = Math.ceil((n - ends) / 2), b = Math.floor((n - ends) / 2), c = Math.ceil(ends / 2), d = Math.floor(ends / 2);
    const gap = Math.min(a ? w / a : 1e9, c ? h / c : 1e9), odd = (a !== b) + (c !== d);
    if (!best || gap > best.gap + .01 || (gap > best.gap - .01 && odd < best.odd)) best = { gap, odd, c: [a, c, b, d] };
  }
  return best.c;
}
function chairs(t) { // positions around an unturned table, clockwise from the top
  const out = [], off = 30;
  if (t.shape === 'round') {
    for (let i = 0; i < t.n; i++) { const a = (i / t.n * 360 - 90) * DEG, r = t.w / 2 + off; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
    return out;
  }
  const [a, b, c, d] = sideCounts(t), W = t.w / 2, H = t.h / 2, at = (i, n, len) => (i + .5) / n * len - len / 2;
  for (let i = 0; i < a; i++) out.push([at(i, a, t.w), -H - off]);
  for (let i = 0; i < b; i++) out.push([W + off, at(i, b, t.h)]);
  for (let i = 0; i < c; i++) out.push([-at(i, c, t.w), H + off]);
  for (let i = 0; i < d; i++) out.push([-W - off, -at(i, d, t.h)]);
  return out;
}
function perGuest(t) {
  if (!t.n) return Infinity;
  if (t.shape === 'round') return Math.PI * t.w / t.n;
  const [a, b, c, d] = sideCounts(t);
  return Math.min(a ? t.w / a : 1e9, c ? t.w / c : 1e9, b ? t.h / b : 1e9, d ? t.h / d : 1e9);
}
function fitTable(t) {
  if (t.shape === 'round') t.w = t.h = Math.max(90, Math.ceil(t.n * PER_GUEST / Math.PI / 10) * 10);
  else if (t.shape === 'square') { t.w = t.h = 80; while (perGuest(t) < PER_GUEST - .1 && t.w < 2400) t.w = t.h = t.w + 10; }
  else { t.h = clamp(t.h, 70, 120); t.w = 120; while (perGuest(t) < PER_GUEST - .1 && t.w < 2400) t.w += 10; }
}
function setChairs(t, n) {
  n = clamp(Math.round(n) || 0, 0, 40);
  const people = t.seats.filter(Boolean);
  if (n < t.n && t.seats.slice(n).some(Boolean)) {
    t.seats = [...people.slice(0, n), ...Array(Math.max(0, n - people.length)).fill(null)];
    const off = people.slice(n); if (off.length) toast(`${off.map(i => guest(i).name).join(', ')} moved back to the guest list.`, true);
  } else t.seats = Array.from({ length: n }, (_, i) => t.seats[i] ?? null);
  t.n = n;
}
function nextName() { const used = new Set(tables().map(t => t.name)); let i = 1; while (used.has(`Table ${i}`)) i++; return `Table ${i}`; }
function make(type) {
  const base = { id: uid(), x: 0, y: 0, rot: 0 };
  if (['round', 'square', 'rect', 'head'].includes(type)) {
    const t = { ...base, kind: 'table', shape: type === 'head' ? 'rect' : type, sides: type === 'head' ? 'one' : 'all', name: type === 'head' ? 'Main table' : nextName(), w: 160, h: 90, n: 8, seats: Array(8).fill(null) };
    fitTable(t); return t;
  }
  if (FITTINGS[type]) { const [name, w, h] = FITTINGS[type]; return { ...base, kind: type, name, w, h, shape: 'rect', colour: '#ece4df' }; }
  const [name, w, h, colour, shape = 'rect'] = AREAS[type]; return { ...base, kind: 'area', name, w, h, colour, shape };
}

/* ---------- Geometry ---------- */
function outline(i, chairsToo = true) {
  let p = [];
  if (i.shape === 'round') { const r = i.w / 2 + (chairsToo && i.n ? 52 : 0); for (let k = 0; k < 16; k++) p.push([Math.cos(k * Math.PI / 8) * r, Math.sin(k * Math.PI / 8) * r]); }
  else {
    let [l, t, r, b] = [-i.w / 2, -i.h / 2, i.w / 2, i.h / 2];
    if (chairsToo && i.kind === 'table') for (const [x, y] of chairs(i)) { l = Math.min(l, x - 22); r = Math.max(r, x + 22); t = Math.min(t, y - 22); b = Math.max(b, y + 22); }
    p = [[l, t], [r, t], [r, b], [l, b]];
  }
  return p.map(([x, y]) => { const [a, b] = turn(x, y, i.rot); return [a + i.x, b + i.y]; });
}
function hits(A, B, slack = 3) {
  for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
    const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length], L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = (y2 - y1) / L, ny = (x1 - x2) / L;
    const span = Q => { const d = Q.map(([x, y]) => x * nx + y * ny); return [Math.min(...d), Math.max(...d)]; };
    const [a, b] = span(A), [c, d] = span(B);
    if (b - slack <= c || d - slack <= a) return false;
  }
  return true;
}
function inside([x, y]) {
  let c = false; const r = doc.room;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
}
const crossesRoom = (p, slack = 3) => doc.room.some((a, i) => { // a wall of the room passes through the shape
  const b = doc.room[(i + 1) % doc.room.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]) > 1 && hits(p, [a, b], slack);
});
const blocks = i => !['door', 'window'].includes(i.kind);
function problem(t) {
  const p = outline(t);
  if (!inside([t.x, t.y]) || crossesRoom(p)) return 'This table or its chairs cross the room wall.';
  const o = doc.items.find(i => i !== t && blocks(i) && hits(p, outline(i)));
  return o ? `This table or its chairs overlap ${o.name || 'another item'}.` : '';
}
const bounds = () => { const x = doc.room.map(p => p[0]), y = doc.room.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const signedArea = () => doc.room.reduce((s, [x, y], i, r) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0) / 2;
function freeSpot(i) {
  const [l, t, r, b] = bounds(), others = doc.items.filter(blocks).map(o => outline(o));
  const [ox, oy] = [i.x, i.y];
  for (let y = t + 50; y < b; y += 50) for (let x = l + 50; x < r; x += 50) {
    i.x = x; i.y = y; const p = outline(i);
    if (inside([x, y]) && !crossesRoom(p, -30) && !others.some(o => hits(p, o, -45))) return true;
  }
  const c = toWorld(svg.clientWidth / 2, svg.clientHeight / 2); i.x = ox || Math.round(c[0]); i.y = oy || Math.round(c[1]); return false;
}
function clipToWall(i, reach = 90) { // doors and windows sit in the nearest room wall
  let best = null;
  doc.room.forEach((a, k) => {
    const b = doc.room[(k + 1) % doc.room.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 20) return;
    const half = Math.min(.5, i.w / 2 / L), u = clamp(((i.x - a[0]) * dx + (i.y - a[1]) * dy) / L / L, half, 1 - half), x = a[0] + dx * u, y = a[1] + dy * u, d = Math.hypot(x - i.x, y - i.y);
    if (!best || d < best.d) best = { d, x, y, rot: Math.atan2(dy, dx) / DEG };
  });
  if (best && best.d < reach) { i.x = best.x; i.y = best.y; i.rot = Math.round(best.rot * 10) / 10; }
}

/* Doors and windows stay in their wall while the room changes around them */
function openings() {
  const n = doc.room.length, out = [];
  for (const i of doc.items) if (i.kind === 'door' || i.kind === 'window') for (let e = 0; e < n; e++) {
    const a = doc.room[e], b = doc.room[(e + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const along = (i.x - a[0]) * d[0] + (i.y - a[1]) * d[1], off = Math.abs((i.x - a[0]) * d[1] - (i.y - a[1]) * d[0]);
    if (off < 2 && along >= 0 && along <= L) { out.push({ id: i.id, e, u: along / L, n }); break; }
  }
  return out;
}
function rehang(list) {
  for (const o of list) {
    const i = byId(o.id); if (!i) continue;
    if (o.n === doc.room.length) { const a = doc.room[o.e], b = doc.room[(o.e + 1) % o.n]; i.x = a[0] + (b[0] - a[0]) * o.u; i.y = a[1] + (b[1] - a[1]) * o.u; }
    clipToWall(i, Infinity);
  }
}

/* ---------- Drawing ---------- */
const toWorld = (px, py) => [(px - view.x) / view.s, (py - view.y) / view.s];
const initials = n => { const w = n.replace(/['’]s plus one$/i, '').split(/\s+/).filter(Boolean); const s = ((w[0]?.[0] || '') + (w.length > 1 ? w.at(-1)[0] : '')).toUpperCase(); return /plus one$/i.test(n) ? '+1' : s; };
const upright = a => { a = ((a % 180) + 180) % 180; return a > 90 ? a - 180 : a; };
const size = (text, width, max) => clamp(width / Math.max(1, text.length) / .54, 9, max).toFixed(1);
const shape = (i, cls, extra = '') => i.shape === 'round' ? `<circle class="${cls}" r="${i.w / 2}" ${extra}/>` : `<rect class="${cls}" x="${-i.w / 2}" y="${-i.h / 2}" width="${i.w}" height="${i.h}" rx="${i.kind === 'wall' ? 0 : 8}" ${extra}/>`;

function drawItem(i, names) {
  const lab = upright(i.rot);
  let s = `<g class="item${i.kind === 'table' && problem(i) ? ' bad' : ''}" data-id="${i.id}" transform="translate(${i.x} ${i.y})">`;
  if (i.kind === 'table') {
    const used = i.seats.filter(Boolean).length, room = i.shape === 'rect' && i.h < i.w ? i.w * .86 : i.w * .76;
    s += `<g transform="rotate(${i.rot})">${shape(i, 'top-t')}</g><g transform="rotate(${lab})"><text class="t-name" y="-9" font-size="${size(i.name, room, 22)}">${esc(i.name)}</text><text class="t-sub" y="13" font-size="16">${used}/${i.n}</text></g>`;
    chairs(i).forEach(([cx, cy], k) => {
      const [x, y] = turn(cx, cy, i.rot), g = i.seats[k] && guest(i.seats[k]);
      s += `<g class="sit" data-seat="${k}"><title>${esc(g ? g.name + (g.diet ? `, ${g.diet}` : '') : `Seat ${k + 1}, empty`)}</title><circle class="seat${g ? ' full' : ''}${g?.diet ? ' diet' : ''}${held && (g?.id === held || !g) ? ' goal' : ''}" cx="${x}" cy="${y}" r="21"/><text class="${g ? '' : 'empty'}" x="${x}" y="${y}" font-size="${g ? 15 : 13}">${g ? esc(initials(g.name)) : k + 1}</text>`;
      if (g && names) {
        const L = Math.hypot(x, y) || 1, ux = x / L, uy = y / L, label = g.name.replace(/^(\S+).*?(['’]s plus one)$/i, '$1 +1').split(' ')[0] + (/plus one$/i.test(g.name) ? ' +1' : '');
        s += `<text class="nm" x="${x + ux * 27}" y="${y + uy * 32}" font-size="15" style="text-anchor:${ux > .35 ? 'start' : ux < -.35 ? 'end' : 'middle'}">${esc(label)}</text>`;
      }
      s += '</g>';
    });
  } else if (i.kind === 'area') {
    const wide = i.w >= i.h * .7, a = wide ? lab : upright(i.rot + 90), len = wide ? i.w : i.h;
    s += `<g transform="rotate(${i.rot})">${shape(i, 'area', `fill="${i.colour}"`)}</g><g transform="rotate(${a})"><text font-weight="600" font-size="${size(i.name, len * .86, 26)}">${esc(i.name)}</text></g>`;
  } else if (i.kind === 'door') s += `<g transform="rotate(${i.rot})"><path class="swing" d="M${-i.w / 2} 0V${i.w / 2}A${i.w / 2} ${i.w / 2} 0 0 0 0 0A${i.w / 2} ${i.w / 2} 0 0 0 ${i.w / 2} ${i.w / 2}V0Z"/>${shape(i, 'opening')}</g>`;
  else if (i.kind === 'window') s += `<g transform="rotate(${i.rot})">${shape(i, 'opening')}<path class="opening" d="M${-i.w / 2} 0H${i.w / 2}"/></g>`;
  else s += `<g transform="rotate(${i.rot})">${i.kind === 'wall' && i.h < 30 ? `<rect x="${-i.w / 2}" y="-20" width="${i.w}" height="40" fill="transparent"/>` : ''}${shape(i, 'wallbit')}</g>`;
  return s + '</g>';
}
const order = i => i.kind === 'area' ? 0 : i.kind === 'table' ? 2 : 1;
function drawPlan({ names, live }) {
  const [l, t, r, b] = bounds(), pts = doc.room.map(p => p.join()).join(' ');
  let s = `<polygon class="floor" points="${pts}"/>`, grid = '';
  if (live) {
    for (let x = Math.ceil(l / 100) * 100; x <= r; x += 100) grid += `<path class="${x % 500 ? 'g1' : 'g5'}" d="M${x} ${t}V${b}"/>`;
    for (let y = Math.ceil(t / 100) * 100; y <= b; y += 100) grid += `<path class="${y % 500 ? 'g1' : 'g5'}" d="M${l} ${y}H${r}"/>`;
    s += `<clipPath id="rc"><polygon points="${pts}"/></clipPath><g clip-path="url(#rc)">${grid}</g>`;
  }
  s += `<polygon class="shell" points="${pts}"/>`;
  return s + [...doc.items].sort((a, b) => order(a) - order(b)).map(i => drawItem(i, names)).join('');
}
function dims(scale) {
  const out = signedArea() > 0 ? 1 : -1;
  return doc.room.map((a, i) => {
    const b = doc.room[(i + 1) % doc.room.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 40) return '';
    const o = 24 * scale * out;
    return `<text class="dim" font-size="${13 * scale}" stroke-width="${4 * scale}" transform="translate(${(a[0] + b[0]) / 2 + dy / L * o} ${(a[1] + b[1]) / 2 - dx / L * o}) rotate(${upright(Math.atan2(dy, dx) / DEG)})">${m(L)} m</text>`;
  }).join('');
}
function handles() {
  const k = 1 / view.s; let s = '';
  for (const id of sel) {
    const i = byId(id); if (!i) continue;
    s += `<g transform="translate(${i.x} ${i.y}) rotate(${i.rot})">${i.shape === 'round' ? `<circle class="pick" r="${i.w / 2 + 5 * k}"/>` : `<rect class="pick" x="${-i.w / 2 - 5 * k}" y="${-i.h / 2 - 5 * k}" width="${i.w + 10 * k}" height="${i.h + 10 * k}" rx="${8 * k}"/>`}`;
    if (sel.size === 1) {
      if (i.kind === 'wall') s += `<circle class="knob" data-knob="a" cx="${-i.w / 2}" r="${8 * k}" style="cursor:move"/><circle class="knob" data-knob="b" cx="${i.w / 2}" r="${8 * k}" style="cursor:move"/>`;
      else {
        const top = i.h / 2 + (i.kind === 'table' && i.n ? 54 : 0) + 24 * k;
        s += `<path class="pick" d="M0 ${i.h / 2}V${top}"/><circle class="knob" data-knob="rot" cy="${top}" r="${9 * k}" style="cursor:grab"/>`;
        const c = i.shape === 'round' ? i.w / 2 * Math.SQRT1_2 : 0, z = (i.kind === 'table' ? 11 : 14) * k, back = i.kind === 'table' ? z : z / 2; // on tables it sits inside, clear of the chairs
        s += `<rect class="knob" data-knob="size" x="${(c || i.w / 2) - back}" y="${(c || i.h / 2) - back}" width="${z}" height="${z}" rx="${3 * k}" style="cursor:nwse-resize"/>`;
      }
    }
    s += '</g>';
  }
  if (roomMode) {
    const r = doc.room;
    r.forEach((a, i) => { const b = r[(i + 1) % r.length]; s += `<path class="edge${roomSel?.edge === i ? ' sel' : ''}" data-edge="${i}" stroke-width="${22 * k}" d="M${a}L${b}"/>`; });
    r.forEach((a, i) => { const b = r[(i + 1) % r.length], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if (Math.hypot(a[0] - b[0], a[1] - b[1]) * view.s > 60) s += `<circle class="plus" data-plus="${i}" cx="${x}" cy="${y}" r="${10 * k}"/><path class="plusx" d="M${x - 5 * k} ${y}h${10 * k}M${x} ${y - 5 * k}v${10 * k}"/>`; });
    r.forEach((a, i) => { s += `<circle class="knob${roomSel?.corner === i ? ' sel' : ''}" data-corner="${i}" cx="${a[0]}" cy="${a[1]}" r="${9 * k}" style="cursor:move"/>`; });
    s += dims(k);
  }
  for (const g of guides) s += `<path class="guide" d="${g}"/>`;
  return s;
}
function draw() {
  svg.innerHTML = `<g transform="translate(${view.x} ${view.y}) scale(${view.s})">${drawPlan({ names: $('#names').checked, live: true })}${handles()}</g>`;
  svg.classList.toggle('draw', tool === 'wall');
}
function fit() {
  const [l, t, r, b] = bounds(), W = svg.clientWidth, H = svg.clientHeight, phone = innerWidth <= 860, p = phone ? 28 : 56, foot = 62; if (!W || !H) return;
  view.s = clamp(Math.min((W - p * 2) / (r - l || 1), (H - p - foot - 16) / (b - t || 1)), .03, 4);
  view.x = (W - (r + l) * view.s) / 2; view.y = p + (H - p - foot - (b + t) * view.s + 0) / 2 - (p - 16) / 2; draw();
}
function zoom(f, cx = svg.clientWidth / 2, cy = svg.clientHeight / 2) {
  const s = clamp(view.s * f, .03, 6), k = s / view.s; view.x = cx - (cx - view.x) * k; view.y = cy - (cy - view.y) * k; view.s = s; draw();
}

/* ---------- Panels ---------- */
function render() { draw(); drawList(); inspect(); chrome(); }
function chrome() {
  const seats = tables().reduce((n, t) => n + t.n, 0), sat = tables().reduce((n, t) => n + t.seats.filter(Boolean).length, 0);
  $('#tally').innerHTML = `${sat} of ${doc.guests.length} seated<span>, ${seats} chairs</span>`;
  $('#left').textContent = `${doc.guests.length - sat} left`;
  $('[data-act=undo]').disabled = !past.length; $('[data-act=redo]').disabled = !future.length;
  const h = $('#hint'); h.hidden = !(held || tool || roomMode);
  if (!h.hidden) h.innerHTML = `<span>${held ? `Choose a seat for ${esc(guest(held).name)}` : tool ? 'Drag across the floor to draw a wall' : 'Drag corners and walls. Use + to add a corner'}</span><button type="button" data-act="done">${roomMode && !held && !tool ? 'Done' : 'Cancel'}</button>`;
  document.querySelectorAll('.palette button').forEach(b => b.classList.toggle('on', b.dataset.add === tool));
  status();
}
function drawList() {
  const q = $('#find').value.trim().toLowerCase(), where = new Map();
  for (const t of tables()) t.seats.forEach(g => g && where.set(g, t.name));
  const list = doc.guests.filter(g => (filter === 'all' || !where.has(g.id) || g.id === held) && g.name.toLowerCase().includes(q));
  $('#list').innerHTML = list.map(g => `<li><button type="button" class="g" data-g="${esc(g.id)}" aria-pressed="${g.id === held}"><span class="chip${where.has(g.id) ? ' in' : ''}">${esc(initials(g.name))}</span><span><b>${esc(g.name)}</b>${where.has(g.id) || g.diet ? `<small>${esc([where.get(g.id), g.diet].filter(Boolean).join(', '))}</small>` : ''}</span></button>${g.src === 'manual' ? `<button type="button" class="ic" data-del="${esc(g.id)}" aria-label="Remove ${esc(g.name)}"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>` : ''}</li>`).join('')
    || `<li class="none">${q ? 'No guest matches that name.' : 'Everyone has a seat.'}</li>`;
  document.querySelectorAll('#filter button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === filter));
}
const field = (k, label, v, min = .2) => `<label class="lab"><span>${label}</span><input type="number" inputmode="decimal" step="0.1" min="${min}" data-k="${k}" value="${v}"></label>`;
const seg = (k, opts, v) => `<div class="seg" role="group">${opts.map(([id, l]) => `<button type="button" data-k="${k}:${id}" aria-pressed="${id === v}">${l}</button>`).join('')}</div>`;
const X = '<svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg>';
function inspect() {
  const el = $('#inspect'), focus = document.activeElement?.dataset?.k, items = [...sel].map(byId).filter(Boolean); let h = '';
  if (items.length > 1) h = `<h2>${items.length} items</h2><p class="note">Drag any of them to move the group.</p><div class="acts"><button type="button" class="btn" data-k="dup">Duplicate</button><button type="button" class="btn" data-k="del">Delete</button></div>`;
  else if (items.length) {
    const i = items[0], T = i.kind === 'table';
    h = `<label class="lab"><span>Name</span><input data-k="name" maxlength="60" value="${esc(i.name)}"></label>`;
    if (T) {
      const gap = perGuest(i), bad = problem(i);
      h += `<div class="block"><b>Shape</b>${seg('shape', [['round', 'Round'], ['square', 'Square'], ['rect', 'Rectangle']], i.shape)}</div>
      <div class="step"><b>Chairs</b><div><button type="button" class="ic" data-k="less" aria-label="One chair fewer"><svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg></button><input type="number" min="0" max="40" data-k="n" aria-label="Number of chairs" value="${i.n}"><button type="button" class="ic" data-k="more" aria-label="One chair more"><svg viewBox="0 0 24 24"><path d="M6 12h12M12 6v12"/></svg></button></div></div>`;
      if (i.shape !== 'round') h += `<div class="block"><b>Chairs on</b>${seg('sides', [['all', 'All sides'], ['long', 'Two sides'], ['one', 'One side']], i.sides)}</div>`;
      if (gap < 55) h += `<div class="warn"><span>Tight: ${Math.round(gap)} cm for each guest. ${PER_GUEST} cm is comfortable.</span><button type="button" class="btn" data-k="fit">Resize table to fit</button></div>`;
      if (bad) h += `<div class="warn">${esc(bad)}</div>`;
    }
    if (i.kind === 'area') h += `<div class="block"><b>Shape</b>${seg('shape', [['rect', 'Rectangle'], ['round', 'Round']], i.shape)}</div><div class="block"><b>Colour</b><div class="swatches">${COLOURS.map((c, n) => `<button type="button" data-k="colour:${c}" style="background:${c}" aria-label="Colour ${n + 1}" aria-pressed="${c === i.colour}"></button>`).join('')}</div></div>`;
    h += `<div class="two">${i.shape === 'round' || (T && i.shape === 'square') ? field('w', i.shape === 'round' ? 'Diameter (m)' : 'Side (m)', m(i.w)) : field('w', 'Length (m)', m(i.w)) + field('h', i.kind === 'wall' ? 'Thickness (m)' : 'Width (m)', m(i.h), .05)}<label class="lab"><span>Turn (degrees)</span><input type="number" step="5" data-k="rot" value="${Math.round(i.rot)}"></label></div>
    <div class="acts"><button type="button" class="btn" data-k="dup">Duplicate</button><button type="button" class="btn" data-k="turn">Turn 90°</button><button type="button" class="btn" data-k="del">Delete</button></div>`;
    if (T) h += `<div class="block"><div class="step"><b>Seating</b>${i.seats.some(Boolean) ? '<button type="button" class="btn" data-k="empty">Clear seats</button>' : ''}</div><ol class="sits">${i.seats.map((id, k) => { const g = id && guest(id); return `<li><button type="button" data-k="seat:${k}"><i>${k + 1}</i>${g ? `<span>${esc(g.name)}${g.diet ? `<br><small class="note">${esc(g.diet)}</small>` : ''}</span>` : `<em>${held ? 'Seat here' : 'Empty'}</em>`}</button>${g ? `<button type="button" class="ic" data-k="off:${k}" aria-label="Unseat ${esc(g.name)}">${X}</button>` : ''}</li>`; }).join('')}</ol></div>`;
  } else {
    const [l, t, r, b] = bounds(), e = roomSel?.edge, c = roomSel?.corner;
    h = `<h2>Room</h2><div class="two">${field('rw', 'Length (m)', m(r - l), 2)}${field('rh', 'Width (m)', m(b - t), 2)}</div><p class="note">Floor area ${Math.round(Math.abs(signedArea()) / 1e4)} m²</p>
    <div class="block"><b>Start from a shape</b><div class="shapes">
      <button type="button" data-k="preset:box"><svg viewBox="0 0 36 26"><path d="M2 3h32v20H2z"/></svg>Box</button><button type="button" data-k="preset:l"><svg viewBox="0 0 36 26"><path d="M2 3h18v9h14v11H2z"/></svg>L</button>
      <button type="button" data-k="preset:t"><svg viewBox="0 0 36 26"><path d="M2 3h32v11h-9v9H11v-9H2z"/></svg>T</button><button type="button" data-k="preset:cut"><svg viewBox="0 0 36 26"><path d="M9 3h18l7 6v8l-7 6H9l-7-6V9z"/></svg>Cut</button></div></div>
    <button type="button" class="btn ${roomMode ? 'on' : ''}" data-k="mode" aria-pressed="${roomMode}">${roomMode ? 'Finish editing walls' : 'Edit walls and corners'}</button>`;
    if (e != null && doc.room[e]) { const A = doc.room[e], B = doc.room[(e + 1) % doc.room.length]; h += `<div class="block"><b>Selected wall</b>${field('edge', 'Length (m)', m(Math.hypot(B[0] - A[0], B[1] - A[1])))}<button type="button" class="btn" data-k="split">Add a corner</button></div>`; }
    if (c != null && doc.room[c]) h += `<div class="block"><b>Selected corner</b><div class="two"><button type="button" class="btn" data-k="square">Square it</button><button type="button" class="btn" data-k="delc" ${doc.room.length < 4 ? 'disabled' : ''}>Remove it</button></div></div>`;
    if (!roomMode) h += '<p class="note">Select a table or area to edit it. Hold Shift to select several.</p>';
  }
  el.innerHTML = h;
  if (focus) el.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

function preset(p) {
  const [l, t, r, b] = bounds(), w = r - l, h = b - t, X = f => l + Math.round(w * f / 10) * 10, Y = f => t + Math.round(h * f / 10) * 10, c = Math.round(Math.min(w, h) * .025) * 10;
  doc.room = { box: [[l, t], [r, t], [r, b], [l, b]], l: [[l, t], [X(.55), t], [X(.55), Y(.45)], [r, Y(.45)], [r, b], [l, b]], t: [[l, t], [r, t], [r, Y(.55)], [X(.72), Y(.55)], [X(.72), b], [X(.28), b], [X(.28), Y(.55)], [l, Y(.55)]], cut: [[l + c, t], [r - c, t], [r, t + c], [r, b - c], [r - c, b], [l + c, b], [l, b - c], [l, t + c]] }[p];
  roomSel = null;
}
function edgeLength(e, len) { // stretch one wall and carry the walls beside it, so square corners stay square
  const r = doc.room, n = r.length, a = r[e], b = r[(e + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], by = len - L, move = [];
  let closed = false;
  for (let k = 1; k < n; k++) {
    const i = (e + k) % n, p = r[i], q = r[(i + 1) % n], M = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; move.push(i);
    if (Math.abs((q[0] - p[0]) * d[0] + (q[1] - p[1]) * d[1]) / M > .02) { closed = true; break; }
  }
  for (const i of closed ? move : [(e + 1) % n]) r[i] = [r[i][0] + d[0] * by, r[i][1] + d[1] * by];
}
function duplicate() {
  change(() => {
    const made = [];
    for (const id of sel) {
      const o = byId(id), c = { ...JSON.parse(JSON.stringify(o)), id: uid() };
      if (c.kind === 'table') { c.seats = Array(c.n).fill(null); if (/^Table \d+$/.test(c.name)) c.name = nextName(); }
      if (sel.size > 1 || !freeSpot(c)) { c.x = o.x + 60; c.y = o.y + 60; }
      doc.items.push(c); made.push(c.id);
    }
    sel = new Set(made);
  });
}
function remove() {
  const lost = [...sel].flatMap(id => byId(id)?.seats?.filter(Boolean) || []).length; if (!sel.size) return;
  change(() => { doc.items = doc.items.filter(i => !sel.has(i.id)); sel.clear(); });
  if (lost) toast(`${lost} ${lost === 1 ? 'guest' : 'guests'} moved back to the guest list.`, true);
}

$('#inspect').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]'); if (!b) return;
  const [k, v] = b.dataset.k.split(/:(.*)/), i = byId([...sel][0]);
  if (k === 'dup') return duplicate();
  if (k === 'del') return remove();
  if (k === 'mode') { roomMode = !roomMode; roomSel = null; return render(); }
  if (k === 'seat') return seatClick(i, +v);
  change(() => {
    if (k === 'shape') { if (i.shape === v) return; i.shape = v; if (i.kind === 'table') { if (v === 'rect') i.h = 90; fitTable(i); } else if (v === 'round') i.w = i.h = Math.min(i.w, i.h); }
    if (k === 'sides') { i.sides = v; if (perGuest(i) < 55) fitTable(i); }
    if (k === 'less') setChairs(i, i.n - 1);
    if (k === 'more') setChairs(i, i.n + 1);
    if (k === 'fit') fitTable(i);
    if (k === 'colour') i.colour = v;
    if (k === 'turn') i.rot = (i.rot + 90) % 360;
    if (k === 'empty') i.seats.fill(null);
    if (k === 'off') i.seats[+v] = null;
    if (k === 'preset') preset(v);
    if (k === 'split') { const n = doc.room.length, a = doc.room[roomSel.edge], c = doc.room[(roomSel.edge + 1) % n]; doc.room.splice(roomSel.edge + 1, 0, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]); roomSel = { corner: roomSel.edge + 1 }; }
    if (k === 'delc' && doc.room.length > 3) { doc.room.splice(roomSel.corner, 1); roomSel = null; }
    if (k === 'square') { // Move the corner so its two walls meet at a right angle, lined up with the room
      const n = doc.room.length, c = roomSel.corner, p = doc.room[(c + n - 1) % n], q = doc.room[(c + 1) % n], o = doc.room[c], A = [p[0], q[1]], B = [q[0], p[1]], d = z => Math.hypot(z[0] - o[0], z[1] - o[1]);
      doc.room[c] = d(A) < d(B) ? A : B;
    }
  });
  if (k === 'preset') fit();
});
$('#inspect').addEventListener('change', e => {
  const k = e.target.dataset.k, i = byId([...sel][0]); if (!k) return;
  const v = parseFloat(String(e.target.value).replace(',', '.')), cm = Math.round(v * 100);
  if (k !== 'name' && !Number.isFinite(v)) return inspect();
  change(() => {
    if (k === 'name') i.name = e.target.value.trim() || i.name;
    if (k === 'n') setChairs(i, v);
    if (k === 'rot') i.rot = v % 360;
    if (k === 'w') { i.w = clamp(cm, 20, 5000); if (i.shape === 'round' || (i.kind === 'table' && i.shape === 'square') || i.kind === 'pillar') i.h = i.w; }
    if (k === 'h') i.h = clamp(cm, 5, 5000);
    if (k === 'edge') edgeLength(roomSel.edge, clamp(cm, 20, 10000));
    if (k === 'rw' || k === 'rh') { const [l, t, r, b] = bounds(), a = k === 'rw' ? 0 : 1, from = a ? t : l, f = clamp(cm, 200, 10000) / ((a ? b - t : r - l) || 1); doc.room.forEach(p => { p[a] = from + (p[a] - from) * f; }); }
  });
  if (k === 'rw' || k === 'rh') fit();
});

/* ---------- Seating ---------- */
function seatGuest(id, t, i) {
  change(() => {
    const from = whereIs(id), there = t.seats[i];
    if (from) from.t.seats[from.i] = there; // two seated guests swap places
    t.seats[i] = id;
  });
}
function seatAtTable(id, t) {
  if (t.seats.includes(id)) return true;
  const i = t.seats.indexOf(null); if (i < 0) { toast(`${t.name} is full. Add a chair or choose another table.`); return false; }
  seatGuest(id, t, i); return true;
}
function seatClick(t, i) {
  if (held) { const g = held; held = null; if (t.seats[i] === g) render(); else seatGuest(g, t, i); }
  else { sel = new Set([t.id]); roomMode = false; held = t.seats[i] || null; render(); }
}
function hold(id) { held = held === id ? null : id; tool = null; roomMode = false; if (held && innerWidth <= 860) showTab(null); render(); }

$('#list').addEventListener('click', e => {
  const d = e.target.closest('[data-del]'); if (d) return change(() => { const w = whereIs(d.dataset.del); if (w) w.t.seats[w.i] = null; if (held === d.dataset.del) held = null; doc.guests = doc.guests.filter(g => g.id !== d.dataset.del); });
  const b = e.target.closest('.g'); if (b && !dragged) hold(b.dataset.g);
});
$('#find').addEventListener('input', drawList);
$('#filter').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { filter = b.dataset.f; drawList(); } });

/* Drag from the guest list or the toolbar onto the plan (mouse and pen; on touch, tap instead) */
let dragged = false;
function dragOut(e, text, drop) {
  dragged = false; if (e.button || e.pointerType === 'touch') return;
  const x0 = e.clientX, y0 = e.clientY; let ghost = null;
  const move = ev => {
    if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) { ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.textContent = text; document.body.append(ghost); dragged = true; }
    if (ghost) ghost.style.transform = `translate(${ev.clientX + 10}px,${ev.clientY + 10}px)`;
  };
  const end = ev => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    if (ghost) { ghost.remove(); if (ev.type === 'pointerup') drop(document.elementFromPoint(ev.clientX, ev.clientY), ev); setTimeout(() => { dragged = false; }); }
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
function dropGuest(id, el) {
  const it = byId(el?.closest?.('.item')?.dataset.id), s = el?.closest?.('.sit');
  if (it?.kind !== 'table') return; held = null;
  if (s) seatGuest(id, it, +s.dataset.seat); else seatAtTable(id, it);
}
$('#list').addEventListener('pointerdown', e => { const b = e.target.closest('.g'); if (b) dragOut(e, guest(b.dataset.g).name, el => dropGuest(b.dataset.g, el)); });

/* ---------- Toolbar ---------- */
const icon = { round: '<circle cx="20" cy="13" r="11"/>', square: '<rect x="9" y="2" width="22" height="22" rx="2"/>', rect: '<rect x="2" y="5" width="36" height="16" rx="2"/>', head: '<rect x="2" y="13" width="36" height="9" rx="2"/><path d="M6 8h4M14 8h4M22 8h4M30 8h4"/>', wall: '<path d="M4 13h32" stroke-width="6"/>', door: '<path d="M10 23V3a20 20 0 0 1 20 20Z"/>', window: '<path d="M3 9h34v8H3zM3 13h34"/>', pillar: '<rect x="13" y="6" width="14" height="14" fill="#3a2118"/>' };
const areaIcon = ([, w, h, c, s]) => { const k = Math.min(34 / w, 24 / h); return s === 'round' ? `<circle cx="20" cy="13" r="9" fill="${c}"/>` : `<rect x="${20 - w * k / 2}" y="${13 - h * k / 2}" width="${w * k}" height="${h * k}" rx="2" fill="${c}"/>`; };
const tile = (id, name, ic, fill) => `<button type="button" data-add="${id}"><svg viewBox="0 0 40 26" fill="${fill}" stroke="#3a2118" stroke-width="1.5">${ic}</svg>${name}</button>`;
$('#palette').innerHTML = [['round', 'Round'], ['square', 'Square'], ['rect', 'Rectangle'], ['head', 'Main table']].map(([a, b]) => tile(a, b, icon[a], '#f7d9de')).join('') + '<i></i>'
  + Object.entries(AREAS).map(([k, a]) => tile(k, k === 'custom' ? 'Other area' : a[0], areaIcon(a), 'none')).join('') + '<i></i>' + Object.entries(FITTINGS).map(([k, a]) => tile(k, a[0], icon[k], 'none')).join('');
function add(type, at) {
  if (type === 'wall' && !at) { tool = tool ? null : 'wall'; held = null; roomMode = false; sel.clear(); showTab(null); return render(); }
  const i = make(type);
  change(() => {
    if (at) { [i.x, i.y] = at.map(v => Math.round(v / 10) * 10); }
    else if (type === 'door' || type === 'window') { const a = doc.room[doc.room.length - 2], b = doc.room.at(-1); i.x = (a[0] + b[0]) / 2; i.y = (a[1] + b[1]) / 2; }
    else if (!freeSpot(i)) toast('There is no clear space for that, so it is in the middle of the view.');
    if (type === 'door' || type === 'window') clipToWall(i);
    doc.items.push(i); sel = new Set([i.id]); roomMode = false; tool = null;
  });
  if (innerWidth <= 860) showTab(null);
}
$('#palette').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !dragged) add(b.dataset.add); });
$('#palette').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b) dragOut(e, b.textContent.trim(), (el, ev) => { if (el?.closest('#svg')) { const r = svg.getBoundingClientRect(); add(b.dataset.add, toWorld(ev.clientX - r.left, ev.clientY - r.top)); } }); });

/* ---------- Working on the plan ---------- */
const fingers = new Map(); let act = null;
const local = e => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const grid = v => $('#snap').checked ? Math.round(v / 10) * 10 : Math.round(v);
function snapTo(items, x, y) { // line up with the middles of other items, or the grid
  guides = []; if (!$('#snap').checked) return [Math.round(x), Math.round(y)];
  const near = 7 / view.s, rest = doc.items.filter(i => !items.includes(i) && i.kind !== 'wall'), pick = (a, v) => rest.reduce((b, i) => Math.abs(i[a] - v) < Math.abs((b?.[a] ?? 1e9) - v) ? i : b, null);
  const a = pick('x', x), b = pick('y', y); let X = grid(x), Y = grid(y);
  if (a && Math.abs(a.x - x) < near) X = a.x;
  if (b && Math.abs(b.y - y) < near) Y = b.y;
  if (a && X === a.x) guides.push(`M${X} ${Math.min(a.y, Y) - 120}V${Math.max(a.y, Y) + 120}`);
  if (b && Y === b.y) guides.push(`M${Math.min(b.x, X) - 120} ${Y}H${Math.max(b.x, X) + 120}`);
  return [X, Y];
}
svg.addEventListener('pointerdown', e => {
  if (e.button > 1) return; svg.focus({ preventScroll: true });
  const p = local(e); fingers.set(e.pointerId, p); svg.setPointerCapture(e.pointerId);
  if (fingers.size === 2) { // pinch: put back whatever the first finger began to move
    if (act?.before && act.moved) { doc = JSON.parse(act.before); }
    const [a, b] = [...fingers.values()]; act = { type: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; guides = []; return draw();
  }
  if (fingers.size > 2) return;
  const w = toWorld(...p), T = e.target, D = T.dataset, id = T.closest('.item')?.dataset.id, seat = T.closest('.sit')?.dataset.seat, before = JSON.stringify(doc);
  act = { type: 'pan', p, w, hung: openings(), start: { ...view }, before, moved: false, shift: e.shiftKey };
  if (e.button === 1) return;
  if (tool === 'wall') { act.type = 'wall'; return; }
  if (D.knob) { act.type = D.knob; act.i = [...sel][0]; act.from = { ...byId(act.i) }; return; }
  if (roomMode) {
    if (D.corner) { act.type = 'corner'; act.n = +D.corner; }
    else if (D.plus) { act.type = 'corner'; act.n = +D.plus + 1; act.add = true; }
    else if (D.edge) { act.type = 'edge'; act.n = +D.edge; act.from = doc.room.map(q => [...q]); }
    return;
  }
  if (seat != null) { act.type = 'seat'; act.i = id; act.seat = +seat; act.g = byId(id).seats[+seat]; if (act.g) return; }
  else if (id) act.type = 'item';
  if (id) { act.i = id; act.set = sel.has(id) ? [...sel] : [id]; act.at = act.set.map(k => [byId(k).x, byId(k).y]); }
});
svg.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId) || !act) return;
  const p = local(e); fingers.set(e.pointerId, p);
  if (act.type === 'pinch') {
    if (fingers.size < 2) return;
    const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    view.x += c[0] - act.c[0]; view.y += c[1] - act.c[1]; zoom(d / (act.d || 1), ...c); act.d = d; act.c = c; return;
  }
  if (!act.moved) {
    if (Math.hypot(p[0] - act.p[0], p[1] - act.p[1]) < (e.pointerType === 'touch' ? 8 : 4)) return;
    act.moved = true; svg.classList.add('busy');
    if (act.set && !sel.has(act.i)) { sel = new Set([act.i]); }
    if (act.add) { const r = doc.room, a = r[act.n - 1], b = r[act.n % r.length]; r.splice(act.n, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }
    if (act.g) { act.ghost = document.createElement('div'); act.ghost.className = 'ghost'; act.ghost.textContent = guest(act.g).name; document.body.append(act.ghost); }
  }
  const w = toWorld(...p), dx = w[0] - act.w[0], dy = w[1] - act.w[1];
  if (act.type === 'pan') { view.x = act.start.x + p[0] - act.p[0]; view.y = act.start.y + p[1] - act.p[1]; }
  else if (act.ghost) { act.ghost.style.transform = `translate(${e.clientX + 10}px,${e.clientY + 10}px)`; return; }
  else if (act.set) {
    const items = act.set.map(byId), k = act.set.indexOf(act.i), [X, Y] = snapTo(items, act.at[k][0] + dx, act.at[k][1] + dy), mx = X - act.at[k][0], my = Y - act.at[k][1];
    items.forEach((i, n) => { i.x = act.at[n][0] + mx; i.y = act.at[n][1] + my; });
    if (items.length === 1 && ['door', 'window'].includes(items[0].kind)) { guides = []; clipToWall(items[0]); }
  } else if (act.type === 'rot') {
    const i = byId(act.i), a = Math.atan2(w[1] - i.y, w[0] - i.x) / DEG - 90; i.rot = ((Math.round(a / (e.shiftKey || !$('#snap').checked ? 1 : 15)) * (e.shiftKey || !$('#snap').checked ? 1 : 15)) % 360 + 360) % 360;
  } else if (act.type === 'size') {
    const i = byId(act.i), f = act.from, [lx, ly] = turn(w[0] - f.x, w[1] - f.y, -f.rot);
    if (i.shape === 'round') i.w = i.h = clamp(grid(Math.hypot(lx, ly) * 2), 20, 5000);
    else { // the opposite corner stays where it is
      let W = clamp(grid(lx + f.w / 2), 20, 5000), H = clamp(grid(ly + f.h / 2), 5, 5000);
      if ((i.kind === 'table' && i.shape === 'square') || i.kind === 'pillar') W = H = Math.max(W, H);
      const [cx, cy] = turn((W - f.w) / 2, (H - f.h) / 2, f.rot); Object.assign(i, { w: W, h: H, x: f.x + cx, y: f.y + cy });
    }
  } else if (act.type === 'a' || act.type === 'b') {
    const f = act.from, s = act.type === 'a' ? 1 : -1, [ox, oy] = turn(s * f.w / 2, 0, f.rot), fixed = [f.x + ox, f.y + oy], end = wallEnd(fixed, w);
    setWall(byId(act.i), act.type === 'a' ? end : fixed, act.type === 'a' ? fixed : end);
  } else if (act.type === 'wall') {
    if (!act.i) { const i = make('wall'); doc.items.push(i); act.i = i.id; act.a = act.w.map(grid); }
    setWall(byId(act.i), act.a, wallEnd(act.a, w));
  } else if (act.type === 'corner') {
    const r = doc.room, n = r.length, q = [grid(w[0]), grid(w[1])], near = 9 / view.s; guides = [];
    if ($('#snap').checked) for (const o of [r[(act.n + 1) % n], r[(act.n + n - 1) % n]]) for (const a of [0, 1]) if (Math.abs(o[a] - w[a]) < near) { q[a] = o[a]; }
    r[act.n] = q; roomSel = { corner: act.n };
  } else if (act.type === 'edge') {
    const r = doc.room, n = r.length, j = (act.n + 1) % n, a = act.from[act.n], b = act.from[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, d = grid(dx * nx + dy * ny);
    r[act.n] = [a[0] + nx * d, a[1] + ny * d]; r[j] = [b[0] + nx * d, b[1] + ny * d]; roomSel = { edge: act.n };
  }
  if (act.type === 'corner' || act.type === 'edge') rehang(act.hung);
  draw();
});
function wallEnd(from, to) { // walls run straight when they are nearly straight
  let [x, y] = to.map(grid); const near = Math.max(12 / view.s, 15);
  if ($('#snap').checked) { if (Math.abs(to[0] - from[0]) < near) x = from[0]; else if (Math.abs(to[1] - from[1]) < near) y = from[1]; } return [x, y];
}
function setWall(i, a, b) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 10) return; Object.assign(i, { w: L, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, rot: Math.atan2(b[1] - a[1], b[0] - a[0]) / DEG }); }
function lift(e) {
  if (!fingers.delete(e.pointerId)) return; const a = act;
  if (a?.type === 'pinch') { if (!fingers.size) act = null; return; }
  act = null; svg.classList.remove('busy'); guides = []; a?.ghost?.remove(); if (!a) return;
  if (e.type === 'pointercancel') { if (a.moved) doc = JSON.parse(a.before); return render(); }
  if (a.moved) {
    if (a.ghost) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (el?.closest('#guests')) change(() => { byId(a.i).seats[a.seat] = null; }); else dropGuest(a.g, el);
      return render();
    }
    if (a.type === 'wall') { tool = null; if (a.i) sel = new Set([a.i]); }
    if (a.type !== 'pan') record(a.before); return render();
  }
  if (held && e.pointerType === 'touch' && a.type !== 'seat') { // chairs are small on a phone, so a near tap counts
    let best = null; for (const s of svg.querySelectorAll('.sit')) { const q = s.querySelector('circle').getBoundingClientRect(), d = Math.hypot(q.x + q.width / 2 - e.clientX, q.y + q.height / 2 - e.clientY); if (d < 20 && (!best || d < best.d)) best = { d, s }; }
    if (best && !(a.i && byId(a.i).kind === 'table')) return seatClick(byId(best.s.closest('.item').dataset.id), +best.s.dataset.seat);
  }
  if (a.type === 'pan') { if (!roomMode && !tool) { sel.clear(); held = null; } roomSel = null; }
  else if (a.type === 'corner') { if (a.add) change(() => { const r = doc.room, p = r[a.n - 1], q = r[a.n % r.length]; r.splice(a.n, 0, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); }); roomSel = { corner: a.n }; }
  else if (a.type === 'edge') roomSel = { edge: a.n };
  else if (a.type === 'seat' && !a.shift) return seatClick(byId(a.i), a.seat);
  else if (a.i && a.set) {
    const i = byId(a.i);
    if (held && i.kind === 'table') { if (seatAtTable(held, i)) held = null; }
    else if (a.shift) { sel.has(a.i) ? sel.delete(a.i) : sel.add(a.i); } else sel = new Set([a.i]);
  }
  render();
}
svg.addEventListener('pointerup', lift); svg.addEventListener('pointercancel', lift);
svg.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * (e.ctrlKey ? .01 : .002)), ...p); }, { passive: false });

addEventListener('keydown', e => {
  const typing = e.target.matches('input,textarea,select'), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if ($('#dlg').open || typing) return;
  if (mod && k === 'z') { e.preventDefault(); return e.shiftKey ? step(future, past) : step(past, future); }
  if (mod && k === 'y') { e.preventDefault(); return step(future, past); }
  if (k === 'escape') { if (held || tool) { held = tool = null; } else if (roomMode) { roomMode = false; roomSel = null; } else sel.clear(); return render(); }
  if (e.target.closest('button,summary')) return;
  if (mod && k === 'd' && sel.size) { e.preventDefault(); return duplicate(); }
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); if (roomSel?.corner != null && doc.room.length > 3) return change(() => { doc.room.splice(roomSel.corner, 1); roomSel = null; }); return remove(); }
  const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (d && sel.size) { e.preventDefault(); const by = e.shiftKey ? 100 : 10; change(() => sel.forEach(id => { const i = byId(id); i.x += d[0] * by; i.y += d[1] * by; })); }
});

/* ---------- Guest names ---------- */
const slug = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'guest';
function toGuests(rows) {
  const out = [], used = new Set(['micaela', 'ryan']);
  for (const r of rows) {
    const name = String(r.name ?? '').trim(); if (!name || /^declined/i.test(String(r.status ?? '').trim())) continue;
    let id = slug(name), n = 2; while (used.has(id)) id = `${slug(name)}-${n++}`; used.add(id);
    out.push({ id, name, diet: String(r.diet ?? '').trim(), src: 'sheet' });
    if (r.plus === true || /^(true|yes|y|1)$/i.test(String(r.plus ?? '').trim())) out.push({ id: id + '+1', name: String(r.plusName ?? '').trim() || `${name}'s plus one`, diet: '', src: 'sheet' });
  }
  return out;
}
function useGuests(list) {
  const next = [...COUPLE.map(g => ({ ...g })), ...list, ...doc.guests.filter(g => g.src === 'manual')], ids = new Set(next.map(g => g.id)), off = [];
  for (const t of tables()) t.seats.forEach((g, i) => { if (g && !ids.has(g)) { off.push(guest(g)?.name || g); t.seats[i] = null; } });
  doc.guests = next; if (held && !ids.has(held)) held = null; return off;
}

/* ---------- Dialogs and messages ---------- */
let toastT;
function toast(text, undo) {
  const t = $('#toast'); t.textContent = text; t.hidden = false;
  if (undo) t.textContent += ' Undo brings them back.';
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 6000);
}
function ask(html, ok) { // ok(form) may return a message to keep the dialog open
  const d = $('#dlg'); d.innerHTML = `<form method="dialog">${html}<p class="warn" role="alert" hidden></p></form>`; const f = d.firstChild;
  f.addEventListener('submit', async e => {
    if (e.submitter?.value !== 'ok') return; e.preventDefault(); e.submitter.disabled = true;
    let msg; try { msg = await ok(f); } catch (err) { msg = err.message; }
    if (msg) { e.submitter.disabled = false; const p = f.querySelector('p.warn[role]'); p.hidden = false; p.textContent = msg; } else if (d.firstChild === f) d.close();
  });
  if (!d.open) d.showModal();
}
const buttons = (ok, no = 'Cancel') => `<div class="acts"><button class="btn" value="no" formnovalidate>${no}</button><button class="btn main" value="ok">${ok}</button></div>`;

function showTab(t) {
  const now = document.querySelector('.tabs .on')?.dataset.tab, next = t === now ? null : t;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === next));
  $('#guests').classList.toggle('show', next === 'guests'); $('#inspect').classList.toggle('show', next === 'inspect'); $('#palette').classList.toggle('show', next === 'add'); $('#grip').hidden = !next;
}
/* On narrow windows the panels open from the bottom. The grip on their top edge drags them up, down or shut. */
const grip = $('#grip'), SIZE = 'venue-designer-panel';
const roomFor = () => Math.max(160, innerHeight - $('.top').offsetHeight - $('.tabs').offsetHeight - 24);
let tall = num(readStore(SIZE), 120, 4000, 0) || Math.min(innerHeight * .56, 480);
function sizePanel(h = tall) { const v = clamp(h, 0, roomFor()); document.documentElement.style.setProperty('--sheet', v + 'px'); grip.setAttribute('aria-valuenow', Math.round(v / roomFor() * 100)); return v; }
const openTab = () => document.querySelector('.tabs .on')?.dataset.tab;
function endSize(h) { if (h < 100) showTab(null); else { tall = h; writeStore(SIZE, Math.round(h)); } sizePanel(); } // dragged right down: shut it, and open at the old size next time
grip.addEventListener('pointerdown', e => {
  if (e.button) return; e.preventDefault(); grip.focus({ preventScroll: true }); grip.setPointerCapture(e.pointerId);
  const y = e.clientY, from = sizePanel(); let h = from;
  const move = ev => { h = sizePanel(from + y - ev.clientY); };
  const end = ev => { for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) grip.removeEventListener(t, f); ev.type === 'pointerup' ? endSize(h) : sizePanel(); };
  grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
});
grip.addEventListener('keydown', e => {
  const d = { ArrowUp: 40, ArrowDown: -40 }[e.key]; if (!d) return;
  e.preventDefault(); e.stopPropagation(); const t = openTab(); endSize(sizePanel(sizePanel() + d)); if (!openTab()) $(`.tabs [data-tab=${t}]`).focus();
});
addEventListener('resize', () => sizePanel()); sizePanel();
$('.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });

const actions = {
  undo: () => step(past, future), redo: () => step(future, past),
  in: () => zoom(1.25), out: () => zoom(.8), fit,
  done: () => { if (held || tool) held = tool = null; else { roomMode = false; roomSel = null; } render(); },
  addguest: () => ask(`<h2>Add a guest</h2><p>For someone who is not in the sheet, such as a supplier who needs a seat.</p><label class="lab"><span>Name</span><input name="n" required maxlength="120" autofocus></label><label class="lab"><span>Dietary needs (optional)</span><input name="d" maxlength="200"></label>${buttons('Add')}`, f => { const name = f.n.value.trim(); if (!name) return 'Enter a name.'; change(() => doc.guests.push({ id: 'm-' + uid(), name, diet: f.d.value.trim(), src: 'manual' })); }),
  export: () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify(doc)], { type: 'application/json' })); a.href = u; a.download = `venue-plan-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); },
  import: () => $('#file').click(),
  clear: () => ask(`<h2>Start again?</h2><p>This removes the room, tables and areas for everyone. Guest names stay on the list. You can undo it.</p>${buttons('Start again')}`, () => { change(() => { doc = { ...blank(), guests: doc.guests }; sel.clear(); held = null; roomSel = null; }); fit(); }),
  print: () => print(),
  password: () => passwordDialog(), signout: signOut
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (b) actions[b.dataset.act]();
  const open = $('.menu[open]'); if (open && !e.target.closest('summary')) open.open = false;
});
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; let d = null; try { d = clean(JSON.parse(await f.text())); } catch { }
  if (!d) return toast('That file is not a venue designer backup.');
  change(() => { doc = d; sel.clear(); held = null; roomSel = null; }); fit(); toast('Backup opened for everyone. Undo returns to the previous plan.');
});
for (const id of ['names', 'snap']) $('#' + id).addEventListener('change', draw);

/* ---------- Print ---------- */
addEventListener('beforeprint', () => {
  const [l, t, r, b] = bounds(), p = 90, open = doc.guests.filter(g => !whereIs(g.id));
  const person = g => `<li>${esc(g.name)}${g.diet ? ` (${esc(g.diet)})` : ''}</li>`;
  const list = (h, gs) => `<div><h3>${esc(h)}</h3><ol>${gs.map(person).join('')}</ol></div>`;
  $('#paper').innerHTML = `<h1>Micaela and Ryan, 25 September 2027</h1><svg viewBox="${l - p} ${t - p} ${r - l + p * 2} ${b - t + p * 2}">${drawPlan({ names: true, live: false })}${dims(1.6)}</svg><div class="lists">${tables().filter(t => t.seats.some(Boolean)).map(t => list(t.name, t.seats.filter(Boolean).map(guest))).join('')}${open.length ? list('Not seated yet', open) : ''}</div>`;
});
addEventListener('afterprint', () => { $('#paper').innerHTML = ''; });

/* ---------- Connection to the private sheet ---------- */
let asked = false, syncT, pushing = false, pulling = false, syncState = '', lastUse = Date.now();
const busy = () => act || (document.activeElement?.matches('#inspect input') && Date.now() - lastUse < 15000); // never change the plan under someone's hands
async function call(l, action, more, signal) {
  try { return await request(l, action, more, signal); }
  catch (err) { if (err.code === 'key' && link === l) { l.key = null; writeStore(LINK, l); clearTimeout(syncT); gate(); } throw err; } // the password was changed on another device
}
const sheetRows = () => tables().flatMap(t => t.seats.map((id, i) => { const g = id && guest(id); return g ? [t.name, i + 1, g.name, g.diet || ''] : null; }).filter(Boolean));
function status() { $('#status').textContent = !link ? '' : syncState || (link.dirty ? 'Saving for everyone' : 'Up to date for everyone'); }
function queueSync(ms = 100) { clearTimeout(syncT); syncT = setTimeout(push, ms); }
async function push() {
  if (!link?.key || !link.dirty) return; if (pushing || act) return queueSync();
  pushing = true; const l = link, sent = JSON.stringify(doc);
  try {
    const r = await call(l, 'save', { layout: sent, rows: sheetRows(), rev: l.rev || 0 });
    if (link !== l) return;
    if (r.conflict) { if (!busy()) take(clean(JSON.parse(r.layout || 'null')), r.rev); queueSync(50); }
    else { writeStore(BASE, JSON.parse(sent)); l.rev = r.rev; l.dirty = JSON.stringify(doc) !== sent; writeStore(LINK, l); if (l.dirty) queueSync(); }
    syncState = '';
  } catch { if (link === l) { syncState = 'Not saved yet, trying again'; queueSync(8000); } }
  finally { pushing = false; status(); }
}
function take(theirs, rev) { // bring in the shared plan and keep edits made here that it does not have yet
  const base = clean(readStore(BASE)) || (rev === link.rev ? theirs : null);
  if (!theirs) { link.rev = rev; link.dirty = true; return writeStore(LINK, link); } // the sheet has no plan yet, so this one becomes it
  const next = base && link.dirty ? merge(base, doc, theirs) : theirs;
  link.dirty = !same(next, theirs); link.rev = rev; writeStore(BASE, theirs); writeStore(LINK, link);
  if (same(next, clean(doc))) return;
  doc = next; writeStore(STORE, doc); settle(); render();
}
async function pull(first) {
  if (!link?.key || pulling || busy()) return; const l = link, from = l.rev; pulling = true;
  try {
    const r = await call(l, 'load'); if (link !== l || busy()) return;
    const late = pushing || l.rev !== from; // a newer plan came in, or is on its way out, while this one was travelling
    if (!late && (first || r.rev !== l.rev || !readStore(BASE))) take(clean(JSON.parse(r.layout || 'null')), r.rev);
    applySheet(r.guests); syncState = ''; if (r.password === false && !asked && !$('#dlg').open) { asked = true; passwordDialog(true); }
  } catch (e) { if (first) throw e; syncState = 'The sheet is not answering'; }
  finally { pulling = false; if (link === l) { if (l.dirty) queueSync(); status(); } }
}
/* The sheet holds each watch request open and answers the moment another browser saves. */
const pause = ms => new Promise(r => setTimeout(r, ms));
let lastNews = 0; // when somebody else's change last came in
const inUse = () => Date.now() - Math.max(lastUse, lastNews) < 6e5;
let hush = null; // stops the open watch request
async function watch() {
  for (;;) {
    const l = link; if (!l?.key || !(l.rev >= 0) || document.visibilityState !== 'visible') { await pause(300); continue; }
    const from = l.rev; hush = new AbortController();
    try {
      const r = await call(l, 'watch', { rev: from, wait: inUse() ? 25000 : 0 }, hush.signal);
      while (link === l && (pushing || busy())) await pause(100);
      if (link === l && l.rev === from && r.rev !== from) { take(clean(JSON.parse(r.layout || 'null')), r.rev); lastNews = Date.now(); if (l.dirty) queueSync(); status(); }
      for (let i = 0; i < 40 && !inUse(); i++) await pause(500);
    } catch { if (!hush.signal.aborted) await pause(5000); } // pull() reports the problem and keeps the plan up to date meanwhile
  }
}
function applySheet(rows) {
  const list = toGuests(rows || []); if (!list.length) return; // an empty answer never clears the list
  const b = JSON.stringify(clean(doc)), off = useGuests(list); if (JSON.stringify(clean(doc)) === b) return;
  save(); render(); if (off.length) toast(`No longer coming, so unseated: ${off.join(', ')}.`);
}
function gate() { // without the password there is no plan to show, so nobody can start a second one
  const shut = !link?.key; $('#gate').hidden = !shut; $('#app').inert = shut; $('#old').hidden = !!link || !doc.items.length;
}
$('#gate form').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, b = f.querySelector('button'), p = $('#gate [role=alert]'); b.disabled = true; p.hidden = true;
  const old = link;
  try {
    link = await signIn(f.p.value, old);
    await pull(true); writeStore(LINK, link); past.length = future.length = 0; f.reset(); gate(); render(); fit();
  } catch (err) { link = old; p.textContent = err.message; p.hidden = false; }
  b.disabled = false;
});
function passwordDialog(first) {
  ask(`<h2>${first ? 'Choose a password' : 'Change the password'}</h2><p>${first ? 'Anyone who opens this page will need it once on each browser. After that the plan opens by itself.' : 'Every other browser will ask for the new password once.'}</p><label class="lab"><span>New password, at least 8 characters</span><input type="password" name="a" required minlength="8" maxlength="200" autocomplete="new-password"></label><label class="lab"><span>Type it again</span><input type="password" name="b" required autocomplete="new-password"></label>${buttons('Save password', first ? 'Later' : 'Cancel')}`, async f => {
    if (f.a.value !== f.b.value) return 'The two passwords are different.';
    const { key } = await call(link, 'password', { password: f.a.value }); link.key = key; writeStore(LINK, link); toast('Password saved.');
  });
}
function signOut() {
  ask(`<h2>Sign out on this browser?</h2><p>The shared plan is not affected.${link.dirty ? ' The latest changes made here are not saved yet and will be lost.' : ''}</p>${buttons('Sign out')}`, () => {
    link = null; for (const k of [LINK, BASE, STORE]) writeStore(k, null); clearTimeout(syncT); doc = blank(); past.length = future.length = 0; settle(); render(); gate();
  });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') return pull(); hush?.abort(); if (link?.dirty) push(); });
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { lastUse = Date.now(); }, true);
let ticks = 0; // the guest list, every 10 seconds while someone is using the page and every 20 when it is only left open
setInterval(() => { if (document.visibilityState === 'visible' && (++ticks % 2 === 0 || inUse())) pull(); }, 10000);

/* ---------- Start ---------- */
let fitted = false;
new ResizeObserver(() => { if (!fitted && svg.clientWidth) { fitted = true; fit(); } else draw(); }).observe(svg);
render(); gate();
pull(); watch();
