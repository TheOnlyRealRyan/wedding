/**
 * Connects the venue designer page to this spreadsheet.
 * Reads the "Guest List" tab. Writes only to "Seating plan" and "Venue designer data", which it creates.
 *
 * @OnlyCurrentDoc
 */

/** The key lives in this script project's properties, never in the code. test() makes it the first time. */
const key_ = () => PropertiesService.getScriptProperties().getProperty('KEY') || '';

function doPost(e) {
  let out;
  try {
    const q = JSON.parse(e.postData.contents);
    if (key_().length < 20 || q.key !== key_()) out = { error: 'key' };
    else if (q.action === 'load') out = load_();
    else if (q.action === 'save') out = save_(q);
    else out = { error: 'unknown request' };
  } catch (err) { out = { error: String(err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/** Run this once from the editor: it asks for permission, makes the key and shows it. */
function test() {
  if (!key_()) PropertiesService.getScriptProperties().setProperty('KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  console.log(guests_().length + ' rows found in the Guest List tab');
  console.log('Key for the venue designer: ' + key_());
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

function load_() { return Object.assign(read_(), { guests: guests_() }); }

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
