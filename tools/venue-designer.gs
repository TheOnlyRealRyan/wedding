/**
 * Connects the venue designer page to this spreadsheet.
 * Reads the "Guest List" tab. Writes only to "Seating plan" and "Venue designer data", which it creates.
 *
 * @OnlyCurrentDoc
 */

/**
 * Browsers sign in with the password and get the key back, which they then send with every request.
 * Both live in this script project's properties, never in the code. test() makes the first key.
 */
const props_ = () => PropertiesService.getScriptProperties();
const key_ = () => props_().getProperty('KEY') || '';
const random_ = () => (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
const hash_ = (salt, text) => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + text, Utilities.Charset.UTF_8));

function doPost(e) {
  let out;
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.action === 'login') out = login_(q);
    else if (key_().length < 20 || q.key !== key_()) out = { error: 'key' };
    else if (q.action === 'load') out = load_();
    else if (q.action === 'watch') out = watch_(q);
    else if (q.action === 'save') out = save_(q);
    else if (q.action === 'password') out = password_(q);
    else out = { error: 'unknown request' };
  } catch (err) { out = { error: String(err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/** Run this once from the editor: it asks for permission, makes the key and shows it. */
function test() {
  if (!key_()) props_().setProperty('KEY', random_());
  console.log(guests_().length + ' rows found in the Guest List tab');
  console.log('Key for the venue designer: ' + key_());
}

function login_(q) { // twenty wrong tries stop new sign-ins for ten minutes. Browsers already signed in carry on
  const cache = CacheService.getScriptCache(), tries = Number(cache.get('tries')) || 0, saved = props_().getProperty('PASSWORD');
  if (tries >= 20) return { error: 'wait' };
  if (!saved || key_().length < 20) return { error: 'no password' };
  const [salt, hash] = saved.split(':');
  if (hash_(salt, String(q.password || '')) !== hash) { cache.put('tries', String(tries + 1), 600); return { error: 'password' }; }
  return { key: key_() };
}

function password_(q) { // a new password also makes a new key, so every other browser has to sign in again
  const text = String(q.password || ''); if (text.length < 8 || text.length > 200) return { error: 'the password needs at least 8 characters' };
  const salt = random_(), key = random_();
  props_().setProperties({ PASSWORD: salt + ':' + hash_(salt, text), KEY: key });
  return { key };
}

function guests_() {
  const rows = SpreadsheetApp.getActive().getSheetByName('Guest List').getDataRange().getDisplayValues();
  const head = rows.shift().map(h => h.trim().toLowerCase()), at = n => head.indexOf(n);
  const col = { name: at('name'), plus: at('plus one'), status: at('rsvp status'), plusName: at('plus-one name'), diet: at('dietary needs') };
  if (col.name < 0) throw Error('no "Name" heading in the Guest List tab');
  return rows.filter(r => r[col.name].trim()).map(r => Object.fromEntries(Object.entries(col).map(([k, i]) => [k, i < 0 ? '' : r[i]])));
}

function tab_(name) {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || ss.insertSheet(name, ss.getNumSheets());
}

function read_() { // A1 holds the version, the rows below hold the plan in pieces that fit in a cell
  const s = SpreadsheetApp.getActive().getSheetByName('Venue designer data');
  if (!s || !s.getLastRow()) return { rev: 0, layout: '' };
  const v = s.getRange(1, 1, s.getLastRow(), 1).getValues().map(r => String(r[0]));
  return { rev: Number(v[0]) || 0, layout: v.slice(1).map(p => p.replace(/^~/, '')).join('') };
}

/** Tells every browser waiting in watch_ about a plan. Call it only while holding the lock, so an older plan never replaces a newer one. */
function announce_(plan, unsaved) { // unsaved: not in the sheet yet. False means the plan was not announced
  const c = CacheService.getScriptCache();
  try { c.put('plan', plan.rev + '\n' + plan.layout, 21600); } // a plan over 100 KB does not fit, so it goes to the sheet first and watch_ reads it there
  catch (e) { if (unsaved) return false; c.remove('plan'); }
  if (unsaved) c.put('unsaved', String(plan.rev), 21600);
  c.put('rev', String(plan.rev), 21600);
  return true;
}

function write_(plan) { // call it only while holding the lock
  const cells = [[plan.rev]], old = SpreadsheetApp.getActive().getSheetByName('Venue designer data'), d = old || tab_('Venue designer data');
  for (let i = 0; i < plan.layout.length; i += 40000) cells.push(['~' + plan.layout.slice(i, i + 40000)]);
  d.clearContents(); d.getRange(1, 1, cells.length, 1).setValues(cells); if (!old) d.hideSheet();
  SpreadsheetApp.flush();
  CacheService.getScriptCache().remove('unsaved');
}

function announced_() { // the plan as last announced, or null when it has to come from the sheet
  const c = CacheService.getScriptCache(), rev = c.get('rev'), plan = rev && c.get('plan') || '', cut = plan.indexOf('\n');
  return cut > 0 && plan.slice(0, cut) === rev ? { rev: Number(rev), layout: plan.slice(cut + 1) } : null;
}

function current_() { // the plan in the sheet, which also corrects what watch_ sees if the two differ
  const plan = read_(), c = CacheService.getScriptCache();
  if (c.get('rev') === String(plan.rev)) return plan;
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const sent = announced_();
    if (sent && c.get('unsaved') === String(sent.rev)) { write_(sent); return sent; } // browsers have this plan but writing it failed, so finish that
    const now = read_(); announce_(now); return now;
  } finally { lock.releaseLock(); }
}

/** Holds the request open until the plan differs from the one the browser has, so a change is passed on at once. */
function watch_(q) {
  const c = CacheService.getScriptCache(), have = String(q.rev), end = Date.now() + Math.min(Number(q.wait) || 0, 25000);
  for (;;) {
    const rev = c.get('rev');
    if (rev === null) { const now = current_(); if (String(now.rev) !== have) return now; }
    else if (rev !== have) return announced_() || current_();
    if (Date.now() >= end) return { rev: Number(have), same: true };
    Utilities.sleep(200);
  }
}

function load_() { return Object.assign(current_(), { guests: guests_(), password: !!props_().getProperty('PASSWORD') }); }

function save_(q) {
  const layout = String(q.layout || '');
  if (!layout || layout.length > 1000000) return { error: 'the plan is empty or too large' };
  JSON.parse(layout);
  const lock = LockService.getScriptLock(), c = CacheService.getScriptCache(); lock.waitLock(15000);
  try {
    const now = announced_() || read_();
    if (now.rev !== Number(q.rev)) return { conflict: true, rev: now.rev, layout: now.layout };
    const rev = now.rev + 1, plan = { rev, layout }, ss = SpreadsheetApp.getActive();
    const early = announce_(plan, true); // everyone else gets it now, while the slower sheet is being written
    write_(plan); if (!early) announce_(plan);

    // Text that starts with = + - or @ would run as a formula, so it is stored as plain text
    const text = v => typeof v === 'number' ? v : String(v == null ? '' : v).replace(/^(?=[=+\-@'])/, "'");
    const rows = [['Table', 'Seat', 'Guest', 'Dietary needs']].concat((q.rows || []).slice(0, 1000).map(r => [0, 1, 2, 3].map(i => text(r[i]))));
    const mark = hash_('', JSON.stringify(rows));
    if (c.get('rows') === mark && ss.getSheetByName('Seating plan')) return { rev }; // nobody changed seats
    const s = tab_('Seating plan');
    s.clearContents(); s.getRange(1, 1, rows.length, 4).setValues(rows); s.getRange(1, 1, 1, 4).setFontWeight('bold'); s.setFrozenRows(1);
    SpreadsheetApp.flush(); c.put('rows', mark, 21600);
    return { rev };
  } finally { lock.releaseLock(); }
}
