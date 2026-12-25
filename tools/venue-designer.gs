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

function load_() { return Object.assign(read_(), { guests: guests_(), password: !!props_().getProperty('PASSWORD') }); }

function save_(q) {
  const layout = String(q.layout || '');
  if (!layout || layout.length > 1000000) return { error: 'the plan is empty or too large' };
  JSON.parse(layout);
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const now = read_();
    if (now.rev !== Number(q.rev)) return { conflict: true, rev: now.rev, layout: now.layout };
    const rev = now.rev + 1, cells = [[rev]];
    for (let i = 0; i < layout.length; i += 40000) cells.push(['~' + layout.slice(i, i + 40000)]);
    const d = tab_('Venue designer data');
    d.clearContents(); d.getRange(1, 1, cells.length, 1).setValues(cells); if (!d.isSheetHidden()) d.hideSheet();

    // Text that starts with = + - or @ would run as a formula, so it is stored as plain text
    const text = v => typeof v === 'number' ? v : String(v == null ? '' : v).replace(/^(?=[=+\-@'])/, "'");
    const rows = [['Table', 'Seat', 'Guest', 'Dietary needs']].concat((q.rows || []).slice(0, 1000).map(r => [0, 1, 2, 3].map(i => text(r[i]))));
    const s = tab_('Seating plan');
    s.clearContents(); s.getRange(1, 1, rows.length, 4).setValues(rows); s.getRange(1, 1, 1, 4).setFontWeight('bold'); s.setFrozenRows(1);
    SpreadsheetApp.flush();
    return { rev };
  } finally { lock.releaseLock(); }
}
